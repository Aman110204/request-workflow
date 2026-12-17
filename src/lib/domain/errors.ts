import type { ErrorCode } from "@/types";

export const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  RATE_LIMITED: 429,
  LLM_ERROR: 502,
  LLM_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "DomainError";
  }
  get httpStatus(): number {
    return HTTP_STATUS[this.code];
  }
}
