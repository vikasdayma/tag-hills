import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export type ErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'FORBIDDEN'
  | 'TENANT_ACCESS_DENIED'
  | 'RESOURCE_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'BUSINESS_RULE_VIOLATION'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, any>;

  constructor(
    message: string,
    code: ErrorCode = 'INTERNAL_ERROR',
    statusCode = 500,
    details?: Record<string, any>
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AuthenticationRequiredError extends AppError {
  constructor(message = 'Authentication required. Please log in.') {
    super(message, 'AUTHENTICATION_REQUIRED', 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access forbidden: Insufficient permissions.') {
    super(message, 'FORBIDDEN', 403);
  }
}

export class TenantAccessDeniedError extends AppError {
  constructor(message = 'Tenant access denied: Not an active member of this organization.') {
    super(message, 'TENANT_ACCESS_DENIED', 403);
  }
}

export class ResourceNotFoundError extends AppError {
  constructor(message = 'The requested resource was not found.') {
    super(message, 'RESOURCE_NOT_FOUND', 404);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Input validation failed.', details?: Record<string, any>) {
    super(message, 'VALIDATION_ERROR', 400, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'A resource with these credentials already exists.') {
    super(message, 'CONFLICT', 409);
  }
}

export class BusinessRuleViolationError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 'BUSINESS_RULE_VIOLATION', 422, details);
  }
}

export class RateLimitedError extends AppError {
  constructor(message = 'Rate limit exceeded. Please try again later.') {
    super(message, 'RATE_LIMITED', 429);
  }
}

/**
 * Standardized API error response handler.
 * Never leaks database credentials, SQL statements, or internal stack traces.
 */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: error.code,
        message: error.message,
        details: error.details,
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  // Handle standard Prisma known errors safely
  const err = error as any;
  if (err?.code === 'P2002') {
    return NextResponse.json(
      {
        success: false,
        error: 'CONFLICT',
        message: 'A unique constraint was violated for this resource.',
      },
      { status: 409 }
    );
  }

  if (err?.code === 'P2025') {
    return NextResponse.json(
      {
        success: false,
        error: 'RESOURCE_NOT_FOUND',
        message: 'The requested record was not found.',
      },
      { status: 404 }
    );
  }

  console.error('[API_ERROR_INTERNAL]', error);

  return NextResponse.json(
    {
      success: false,
      error: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred. Please try again.',
    },
    { status: 500 }
  );
}
