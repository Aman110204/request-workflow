import {
  ERROR_CODES,
  type Action,
  type Actor,
  type ClientErrorCode,
  type CreateRequestInput,
  type ErrorCode,
  type RequestDraft,
  type RequestItem,
  type Stats,
  type Status,
  type ValidationDetails,
} from "./types";

/** Thrown for every non-2xx response (and for network failures). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly details: ValidationDetails | undefined;

  constructor(
    status: number,
    code: ClientErrorCode,
    message: string,
    details?: ValidationDetails,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function parseDetails(value: unknown): ValidationDetails | undefined {
  if (!isRecord(value)) return undefined;
  const fieldErrors: Record<string, string[] | undefined> = {};
  if (isRecord(value.fieldErrors)) {
    for (const [key, messages] of Object.entries(value.fieldErrors)) {
      fieldErrors[key] = toStringArray(messages);
    }
  }
  return { formErrors: toStringArray(value.formErrors), fieldErrors };
}

function toApiError(status: number, payload: unknown): ApiError {
  if (isRecord(payload) && isRecord(payload.error)) {
    const { code, message, details } = payload.error;
    if (isErrorCode(code) && typeof message === "string") {
      return new ApiError(status, code, message, parseDetails(details));
    }
  }
  return new ApiError(status, "INTERNAL_ERROR", `Unexpected response from the server (HTTP ${status}).`);
}

interface CallOptions {
  method?: "GET" | "POST";
  body?: unknown;
}

async function call<T>(actor: Actor, path: string, options: CallOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "x-user-id": actor.id,
    "x-user-role": actor.role,
  };
  if (options.body !== undefined) headers["content-type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server. Check your connection and try again.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  if (!response.ok) throw toApiError(response.status, payload);
  if (isRecord(payload) && "data" in payload) return payload.data as T;
  throw new ApiError(response.status, "INTERNAL_ERROR", "The server returned an unexpected response.");
}

export function createRequest(actor: Actor, input: CreateRequestInput): Promise<RequestItem> {
  return call<RequestItem>(actor, "/api/requests", { method: "POST", body: input });
}

export function listRequests(actor: Actor, status?: Status): Promise<RequestItem[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return call<RequestItem[]>(actor, `/api/requests${query}`);
}

export function getRequest(actor: Actor, id: string): Promise<RequestItem> {
  return call<RequestItem>(actor, `/api/requests/${encodeURIComponent(id)}`);
}

export function transitionRequest(actor: Actor, id: string, action: Action): Promise<RequestItem> {
  return call<RequestItem>(actor, `/api/requests/${encodeURIComponent(id)}/transition`, {
    method: "POST",
    body: { action },
  });
}

export function getStats(actor: Actor): Promise<Stats> {
  return call<Stats>(actor, "/api/stats");
}

export async function isExtractionEnabled(actor: Actor): Promise<boolean> {
  const result = await call<{ enabled: boolean }>(actor, "/api/extract");
  return result.enabled;
}

export function extractDraft(actor: Actor, text: string): Promise<RequestDraft> {
  return call<RequestDraft>(actor, "/api/extract", { method: "POST", body: { text } });
}
