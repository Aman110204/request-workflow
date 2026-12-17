import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError } from "@/lib/domain/errors";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

function fail(code: string, message: string, status: number, details?: unknown): NextResponse {
  return NextResponse.json({ error: { code, message, details } }, { status });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new DomainError("VALIDATION_ERROR", "Malformed JSON body");
  }
}

export async function handle(fn: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof DomainError) {
      return fail(err.code, err.message, err.httpStatus, err.details);
    }
    if (err instanceof ZodError) {
      return fail("VALIDATION_ERROR", "Invalid request", 400, err.flatten());
    }
    console.error(err);
    return fail("INTERNAL_ERROR", "Something went wrong", 500);
  }
}
