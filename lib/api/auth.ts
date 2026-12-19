import {
  type PermissionAction,
  type PermissionModule,
  type RolePermissions,
  type WorkspaceRole,
} from "@/types/content";
import { emptyPermissions, normalizePermissions } from "@/lib/permissions";
import { apiRequest, resetCsrfToken, type ApiError } from "./client";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export type Session = {
  user: SessionUser;
  role: WorkspaceRole;
};

type CurrentUserDto = {
  id: string;
  name: string;
  email: string;
  role: { id: string; name: string };
  permissions: Record<string, string[]>;
};

export type LoginInput = { email: string; password: string };

function toPermissions(raw: Record<string, string[]> | undefined): RolePermissions {
  const normalized = normalizePermissions(raw ?? {});
  return normalized ?? emptyPermissions();
}

/** POST /auth/login; the backend sets the session cookies. */
export async function loginRequest(input: LoginInput): Promise<void> {
  await apiRequest("/auth/login", {
    method: "POST",
    body: { email: input.email.trim(), password: input.password },
  });
  resetCsrfToken();
}

/** POST /auth/logout; always clears the cached CSRF token. */
export async function logoutRequest(): Promise<void> {
  try {
    await apiRequest("/auth/logout", { method: "POST" });
  } finally {
    resetCsrfToken();
  }
}

/** POST /auth/forgot-password; always accepted by the backend. */
export async function forgotPasswordRequest(email: string): Promise<void> {
  await apiRequest("/auth/forgot-password", {
    method: "POST",
    body: { email: email.trim() },
  });
}

/** POST /auth/reset-password; consumes a single-use reset token. */
export async function resetPasswordRequest(input: {
  token: string;
  password: string;
}): Promise<void> {
  await apiRequest("/auth/reset-password", {
    method: "POST",
    body: { token: input.token.trim(), password: input.password },
  });
  resetCsrfToken();
}

/**
 * POST /auth/change-password; the backend revokes all sessions and clears the
 * cookies, so the caller must end the local session and return to sign-in.
 */
export async function changePasswordRequest(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await apiRequest("/auth/change-password", {
    method: "POST",
    body: input,
  });
  resetCsrfToken();
}

/** GET /auth/me: the signed-in user with role and effective permissions. */
export async function fetchSession(): Promise<Session> {
  const data = await apiRequest<CurrentUserDto>("/auth/me");
  return {
    user: { id: data.id, name: data.name, email: data.email },
    role: {
      id: data.role?.id ?? "",
      name: data.role?.name ?? data.role?.id ?? "Member",
      permissions: toPermissions(data.permissions),
    },
  };
}

export type { PermissionAction, PermissionModule, RolePermissions };
export type { ApiError };
