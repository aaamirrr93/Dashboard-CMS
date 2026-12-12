import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiRequest,
  notifyUnauthorized,
  resetCsrfToken,
  setUnauthorizedHandler,
} from "./client";

type Call = { url: string; init: RequestInit };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorResponse(
  status: number,
  code: string,
  message = "Failed",
  fields?: unknown[],
): Response {
  return jsonResponse({ error: { code, message, traceId: "t-1", fields } }, status);
}

describe("apiRequest", () => {
  let calls: Call[];
  let handler: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetCsrfToken();
    calls = [];
    handler = vi.fn();
    setUnauthorizedHandler(handler);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setUnauthorizedHandler(null);
  });

  function stub(responses: Array<() => Response>) {
    const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      const next = responses.shift();
      if (!next) throw new Error(`Unexpected request to ${url}`);
      return next();
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("unwraps the data envelope and sends the CSRF header on writes", async () => {
    stub([
      () => jsonResponse({ data: { token: "csrf-1", headerName: "X-XSRF-TOKEN" } }),
      () => jsonResponse({ data: { ok: true }, meta: { requestId: "r-1" } }),
    ]);

    const result = await apiRequest<{ ok: boolean }>("/admin/roles", {
      method: "POST",
      body: { name: "Reviewer" },
    });

    expect(result).toEqual({ ok: true });
    expect(calls[0].url).toBe("/api/v1/auth/csrf");
    expect(calls[1].url).toBe("/api/v1/admin/roles");
    expect((calls[1].init.headers as Record<string, string>)["X-XSRF-TOKEN"]).toBe(
      "csrf-1",
    );
    expect(calls[1].init.credentials).toBe("include");
    expect(calls[1].init.body).toBe(JSON.stringify({ name: "Reviewer" }));
  });

  it("does not fetch the CSRF token for GET requests", async () => {
    stub([() => jsonResponse({ data: [] })]);
    await apiRequest("/admin/roles");
    expect(calls).toHaveLength(1);
    expect(calls[0].init.method).toBe("GET");
  });

  it("parses the error envelope into ApiError with field errors", async () => {
    stub([
      () =>
        errorResponse(422, "ENTRY_VALIDATION_FAILED", "Invalid entry", [
          { path: "data.title", message: "Required" },
        ]),
    ]);

    await expect(apiRequest("/admin/entries")).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      code: "ENTRY_VALIDATION_FAILED",
      traceId: "t-1",
      fields: [{ path: "data.title", message: "Required" }],
    });
  });

  it("refreshes once on a stale token and retries the request", async () => {
    stub([
      () => errorResponse(401, "TOKEN_STALE"),
      () => new Response(null, { status: 204 }),
      () => jsonResponse({ data: { id: "1" } }),
    ]);

    await expect(apiRequest("/auth/me")).resolves.toEqual({ id: "1" });
    expect(calls.map((call) => call.url)).toEqual([
      "/api/v1/auth/me",
      "/api/v1/auth/refresh",
      "/api/v1/auth/me",
    ]);
    expect(handler).not.toHaveBeenCalled();
  });

  it("reports the session as unauthorized when the refresh also fails", async () => {
    stub([
      () => errorResponse(401, "UNAUTHORIZED"),
      () => errorResponse(401, "INVALID_REFRESH_TOKEN"),
    ]);

    await expect(apiRequest("/admin/users")).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not refresh on INVALID_CREDENTIALS", async () => {
    stub([
      () => jsonResponse({ data: { token: "csrf-1", headerName: "X-XSRF-TOKEN" } }),
      () => errorResponse(401, "INVALID_CREDENTIALS", "Invalid email or password."),
    ]);

    await expect(
      apiRequest("/auth/login", { method: "POST", body: {} }),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(calls.map((call) => call.url)).toEqual([
      "/api/v1/auth/csrf",
      "/api/v1/auth/login",
    ]);
  });

  it("shares one refresh between concurrent 401 responses", async () => {
    let releaseRefresh: () => void = () => {};
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    let firstCall = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/v1/auth/refresh") {
        await refreshGate;
        return new Response(null, { status: 204 });
      }
      if (firstCall) {
        firstCall = false;
        return errorResponse(401, "UNAUTHORIZED");
      }
      return jsonResponse({ data: url });
    });
    vi.stubGlobal("fetch", fetchMock);

    const a = apiRequest("/admin/users");
    const b = apiRequest("/admin/roles");
    await Promise.resolve();
    releaseRefresh();
    await Promise.all([a, b]);

    const refreshCalls = fetchMock.mock.calls.filter(
      ([url]) => url === "/api/v1/auth/refresh",
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it("notifies the auth layer only once per failed session", () => {
    notifyUnauthorized();
    notifyUnauthorized();
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
