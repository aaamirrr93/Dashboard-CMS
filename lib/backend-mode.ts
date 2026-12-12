/**
 * Per-build backend selection. The default stays `local`, so the app keeps
 * working with browser storage until the HTTP backend is explicitly enabled.
 */
export type BackendMode = "http" | "local";

export const BACKEND_MODE: BackendMode =
  process.env.NEXT_PUBLIC_CMS_BACKEND === "http" ? "http" : "local";

export function isHttpBackend(): boolean {
  return BACKEND_MODE === "http";
}
