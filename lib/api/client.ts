/**
 * Typed fetch wrapper for the CMS backend.
 *
 * Every response uses one of two envelopes:
 *   success: `{ data, meta }`
 *   failure: `{ error: { code, message, traceId, fields[] } }`
 *
 * Cookies carry the session, so every request asks for `credentials:
 * "include"`. Non-GET requests also need the CSRF token, which is fetched once
 * from `GET /auth/csrf` and sent in the backend's header name. A 401 with a
 * refreshable code triggers one single-flight `POST /auth/refresh` and one
 * retry; a failed refresh sends the browser to the sign-in page.
 */

export type ApiFieldError = {
  path: string;
  code?: string;
  message: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly traceId: string;
  readonly fields: ApiFieldError[];
  readonly details?: unknown;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    traceId?: string;
    fields?: ApiFieldError[];
    details?: unknown;
  }) {
    super(input.message);
    this.name = "ApiError";
    this.status = input.status;
    this.code = input.code;
    this.traceId = input.traceId ?? "";
    this.fields = input.fields ?? [];
    this.details = input.details;
  }

  /** Message plus the backend trace id, for a toast or an alert. */
  get report(): string {
    return this.traceId ? `${this.message} (trace ${this.traceId})` : this.message;
  }
}

type Meta = { requestId?: string; timestamp?: string };
type SuccessEnvelope<T> = { data: T; meta?: Meta };
type ErrorBody = {
  code?: string;
  message?: string;
  traceId?: string;
  fields?: ApiFieldError[];
  details?: unknown;
};
type ErrorEnvelope = { error?: ErrorBody };

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api/v1"
).replace(/\/+$/, "");

/** 401 codes that a refresh call can fix; other 401s mean "sign in again". */
const REFRESHABLE_CODES = new Set(["UNAUTHORIZED", "TOKEN_STALE"]);
/** Endpoints that must not recurse into the refresh flow. */
const AUTH_PATHS = [
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/change-password",
];

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
};

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function isAuthPath(path: string): boolean {
  return AUTH_PATHS.some((prefix) => path.startsWith(prefix));
}

function isEnvelope<T>(value: unknown): value is SuccessEnvelope<T> {
  return typeof value === "object" && value !== null && "data" in value;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = await readBody(response);
  const error =
    typeof body === "object" && body !== null && "error" in body
      ? (body as ErrorEnvelope).error
      : undefined;
  return new ApiError({
    status: response.status,
    code: error?.code ?? `HTTP_${response.status}`,
    message:
      error?.message ??
      (response.statusText || `The request failed (${response.status}).`),
    traceId: error?.traceId,
    fields: error?.fields,
    details: error?.details,
  });
}

type CsrfToken = { token: string; headerName: string };

let csrfToken: CsrfToken | null = null;
let csrfPromise: Promise<CsrfToken> | null = null;

/** Reads the CSRF token once per session and caches it. */
export function ensureCsrfToken(): Promise<CsrfToken> {
  if (csrfToken) return Promise.resolve(csrfToken);
  if (!csrfPromise) {
    csrfPromise = fetch(apiUrl("/auth/csrf"), {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (!response.ok) throw await toApiError(response);
        const body = await readBody(response);
        const data = isEnvelope<Partial<CsrfToken>>(body) ? body.data : {};
        const token: CsrfToken = {
          token: data.token ?? "",
          headerName: data.headerName || "X-XSRF-TOKEN",
        };
        csrfToken = token;
        return token;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

/** Drops the cached token; call after login and logout. */
export function resetCsrfToken(): void {
  csrfToken = null;
  csrfPromise = null;
}

let refreshPromise: Promise<boolean> | null = null;

/** Single-flight refresh: concurrent 401s share one refresh request. */
export function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(apiUrl("/auth/refresh"), {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then((response) => {
        if (response.ok) {
          resetCsrfToken();
          return true;
        }
        return false;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers what happens when the session cannot be refreshed. The auth store
 * uses it to mark the session anonymous; the workspace route guard then moves
 * the browser to the sign-in page through the router.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized(): void {
  unauthorizedHandler?.();
}

/**
 * Sends one API request and returns the unwrapped `data` value.
 * Throws `ApiError` for every non-2xx response.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const isWrite = method !== "GET";
  let retried = false;
  let csrfRetried = false;

  for (;;) {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...options.headers,
    };
    const isFormData =
      typeof FormData !== "undefined" && options.body instanceof FormData;
    if (options.body !== undefined && !isFormData) {
      headers["Content-Type"] = "application/json";
    }
    if (isWrite) {
      const csrf = await ensureCsrfToken();
      if (csrf.token) headers[csrf.headerName] = csrf.token;
    }

    const response = await fetch(apiUrl(path), {
      method,
      credentials: "include",
      headers,
      body:
        options.body === undefined
          ? undefined
          : isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: options.signal,
    });

    if (response.ok) {
      if (response.status === 204) return undefined as T;
      const body = await readBody(response);
      return (isEnvelope<T>(body) ? body.data : (body as T)) ?? (undefined as T);
    }

    const error = await toApiError(response);
    // A rotated or cleared CSRF cookie makes the cached token stale; fetch a
    // fresh token once and retry the write before reporting the failure.
    if (
      response.status === 403 &&
      error.code === "CSRF_TOKEN_INVALID" &&
      isWrite &&
      !csrfRetried
    ) {
      csrfRetried = true;
      resetCsrfToken();
      continue;
    }
    const canRefresh =
      response.status === 401 &&
      REFRESHABLE_CODES.has(error.code) &&
      !isAuthPath(path) &&
      !retried;
    if (canRefresh) {
      retried = true;
      if (await refreshSession()) continue;
      notifyUnauthorized();
    } else if (response.status === 401 && !isAuthPath(path)) {
      notifyUnauthorized();
    }
    throw error;
  }
}
