import type { WorkspaceRole } from "@/types/content";
import { BACKEND_MODE } from "@/lib/backend-mode";
import {
  fetchSession,
  loginRequest,
  logoutRequest,
  type Session,
  type SessionUser,
} from "@/lib/api/auth";
import { listRoles } from "@/lib/api/roles";
import { ApiError, setUnauthorizedHandler } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";

/**
 * Client session state for HTTP mode. In local mode there is no server
 * session: the prototype keeps its preview-role behaviour and never talks to
 * the network.
 */
export type SessionStatus = "loading" | "anonymous" | "authenticated" | "local";

export type AuthState = {
  status: SessionStatus;
  user: SessionUser | null;
  role: WorkspaceRole | null;
  /** Roles are owned by the backend in HTTP mode; never seeded. */
  roles: WorkspaceRole[];
  error: string;
};

const INITIAL: AuthState = {
  status: BACKEND_MODE === "http" ? "loading" : "local",
  user: null,
  role: null,
  roles: [],
  error: "",
};

let state: AuthState = INITIAL;

// A failed refresh marks the session anonymous; the route guard redirects.
setUnauthorizedHandler(() => {
  if (state.status === "anonymous") return;
  publish({
    status: "anonymous",
    user: null,
    role: null,
    roles: [],
    error: "Your session ended. Sign in again.",
  });
});
const SERVER_STATE = INITIAL;
const listeners = new Set<() => void>();

function publish(patch: Partial<AuthState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAuthSnapshot(): AuthState {
  return state;
}

export function getAuthServerSnapshot(): AuthState {
  return SERVER_STATE;
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.report;
  return error instanceof Error && error.message
    ? error.message
    : "The request failed.";
}

async function applySession(session: Session): Promise<void> {
  const roles = hasPermission(session.role, "roles", "read")
    ? await listRoles().catch(() => [] as WorkspaceRole[])
    : [];
  publish({
    status: "authenticated",
    user: session.user,
    role: session.role,
    roles,
    error: "",
  });
}

let loadPromise: Promise<void> | null = null;

/** Reads the session once; concurrent callers share the request. */
export function loadSession(): Promise<void> {
  if (BACKEND_MODE !== "http") return Promise.resolve();
  if (!loadPromise) {
    loadPromise = fetchSession()
      .then(applySession)
      .catch((error: unknown) => {
        publish({
          status: "anonymous",
          user: null,
          role: null,
          roles: [],
          error: authErrorMessage(error),
        });
      });
  }
  return loadPromise;
}

/** Re-reads the role list, for example after an edit on the Roles screen. */
export async function reloadRoles(): Promise<WorkspaceRole[]> {
  const roles = await listRoles();
  publish({ roles });
  return roles;
}

export async function signInSession(input: {
  email: string;
  password: string;
}): Promise<void> {
  await loginRequest(input);
  try {
    await applySession(await fetchSession());
  } catch (error) {
    publish({
      status: "anonymous",
      user: null,
      role: null,
      roles: [],
      error: authErrorMessage(error),
    });
    throw error;
  }
}

export async function signOutSession(): Promise<void> {
  try {
    await logoutRequest();
  } finally {
    loadPromise = null;
    publish({
      status: "anonymous",
      user: null,
      role: null,
      roles: [],
      error: "",
    });
  }
}
