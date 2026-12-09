import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

const SALT_ROUNDS = 12;

export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, SALT_ROUNDS);
}

export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}

/**
 * Generates a cryptographically secure random temporary password.
 * Uses Node.js crypto.randomBytes for CSPRNG — Math.random() is NOT used.
 * Excludes visually ambiguous characters: O, 0, I, l, 1.
 */
export function generateTempPassword(length = 12): string {
  // Unambiguous character set (no O, 0, I, l, 1)
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#!";
  const charCount = chars.length;
  let result = "";
  // Generate cryptographically secure random bytes
  const randomBuf = randomBytes(length * 2); // extra bytes to handle modulo bias
  let byteIdx = 0;
  while (result.length < length) {
    const byte = randomBuf[byteIdx++];
    // Reject values that would cause modulo bias (256 % charCount != 0)
    if (byte < Math.floor(256 / charCount) * charCount) {
      result += chars[byte % charCount];
    }
    // If we run out of bytes, get more
    if (byteIdx >= randomBuf.length) {
      const moreBuf = randomBytes(length * 2);
      moreBuf.copy(randomBuf);
      byteIdx = 0;
    }
  }
  return result;
}
