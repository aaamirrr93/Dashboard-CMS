import type { WorkspaceUser } from "@/types/content";
import { apiRequest } from "./client";

type UserDto = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName?: string;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string | null;
  activationToken?: string | null;
};

export type CreateUserInput = {
  name: string;
  email: string;
  password?: string;
  roleId: string;
};

export type UpdateUserInput = {
  name?: string;
  email?: string;
  roleId?: string;
  active?: boolean;
};

export type CreateUserResult = {
  user: WorkspaceUser;
  /** Present in development when the account is created without a password. */
  activationToken?: string;
};

export type IssuedToken = {
  token?: string;
  expiresAt: string;
};

function toUser(dto: UserDto): WorkspaceUser {
  const now = new Date().toISOString();
  const user: WorkspaceUser = {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    roleId: dto.roleId,
    active: dto.active ?? true,
    createdAt: dto.createdAt ?? now,
    updatedAt: dto.updatedAt ?? dto.createdAt ?? now,
  };
  if (dto.lastLoginAt) user.lastLoginAt = dto.lastLoginAt;
  return user;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 100;

/** GET /admin/users, reading every page. */
export async function listUsers(): Promise<WorkspaceUser[]> {
  const all: UserDto[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      page: String(page),
      size: String(PAGE_SIZE),
      sort: "createdAt,desc",
    });
    const rows = await apiRequest<UserDto[]>(`/admin/users?${params.toString()}`);
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all.map(toUser);
}

/** POST /admin/users */
export async function createUser(
  input: CreateUserInput,
): Promise<CreateUserResult> {
  const body: Record<string, unknown> = {
    name: input.name,
    email: input.email,
    roleId: input.roleId,
  };
  if (input.password) body.password = input.password;
  const data = await apiRequest<UserDto>("/admin/users", {
    method: "POST",
    body,
  });
  const result: CreateUserResult = { user: toUser(data) };
  if (data.activationToken) result.activationToken = data.activationToken;
  return result;
}

/** PATCH /admin/users/{id} */
export async function updateUser(
  id: string,
  input: UpdateUserInput,
): Promise<WorkspaceUser> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.email !== undefined) body.email = input.email;
  if (input.roleId !== undefined) body.roleId = input.roleId;
  if (input.active !== undefined) body.active = input.active;
  const data = await apiRequest<UserDto>(
    `/admin/users/${encodeURIComponent(id)}`,
    { method: "PATCH", body },
  );
  return toUser(data);
}

/** DELETE /admin/users/{id}; soft delete (deactivates and revokes sessions). */
export async function deleteUser(id: string): Promise<void> {
  await apiRequest<void>(`/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** POST /admin/users/{id}/revoke-sessions */
export async function revokeUserSessions(id: string): Promise<void> {
  await apiRequest<void>(
    `/admin/users/${encodeURIComponent(id)}/revoke-sessions`,
    { method: "POST" },
  );
}

/** POST /admin/users/{id}/reset-password */
export async function resetUserPassword(id: string): Promise<IssuedToken> {
  const data = await apiRequest<IssuedToken>(
    `/admin/users/${encodeURIComponent(id)}/reset-password`,
    { method: "POST" },
  );
  return {
    ...(data?.token ? { token: data.token } : {}),
    expiresAt: data?.expiresAt ?? "",
  };
}
