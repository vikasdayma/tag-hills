import Redis from 'ioredis';
import { env } from '@/lib/config/env';
import { RateLimitedError } from '@/lib/errors/api-error';

let redisClient: Redis | null = null;

export function getRedisClient(): Redis | null {
  if (redisClient) return redisClient;
  if (!env.REDIS_URL) return null;
  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    redisClient.on('error', (err) => {
      // Suppress noisy logs in test environments
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[Redis] Connection warning:', err.message);
      }
    });
    return redisClient;
  } catch {
    return null;
  }
}

export class RateLimiter {
  /**
   * Rate limits a key using Redis increment and expiration.
   * Throws RateLimitedError if limit exceeded.
   */
  static async check(
    key: string,
    limit: number = 60,
    windowSeconds: number = 60
  ): Promise<{ current: number; remaining: number; reset: number }> {
    const redis = getRedisClient();
    if (!redis) {
      return { current: 1, remaining: limit - 1, reset: windowSeconds };
    }

    try {
      const redisKey = `ratelimit:${key}`;
      const current = await redis.incr(redisKey);

      if (current === 1) {
        await redis.expire(redisKey, windowSeconds);
      }

      const ttl = await redis.ttl(redisKey);

      if (current > limit) {
        throw new RateLimitedError(`Rate limit of ${limit} requests per ${windowSeconds}s exceeded.`);
      }

      return {
        current,
        remaining: Math.max(0, limit - current),
        reset: ttl > 0 ? ttl : windowSeconds,
      };
    } catch (err) {
      if (err instanceof RateLimitedError) throw err;
      // In case Redis is unreachable, fail-open to not block users
      return { current: 1, remaining: limit - 1, reset: windowSeconds };
    }
  }
}

export class TokenBlacklist {
  /**
   * Blacklists a revoked JWT session token in Redis until its natural expiration
   */
  static async revoke(token: string, expirySeconds: number = 7 * 24 * 60 * 60): Promise<void> {
    const redis = getRedisClient();
    if (!redis) return;

    try {
      const key = `blacklist:${token}`;
      await redis.set(key, 'revoked', 'EX', expirySeconds);
    } catch (err) {
      console.warn('[TokenBlacklist] Failed to revoke token in Redis:', err);
    }
  }

  /**
   * Checks if a JWT token has been explicitly revoked
   */
  static async isRevoked(token: string): Promise<boolean> {
    const redis = getRedisClient();
    if (!redis) return false;

    try {
      const key = `blacklist:${token}`;
      const status = await redis.get(key);
      return status === 'revoked';
    } catch {
      return false;
    }
  }
}
