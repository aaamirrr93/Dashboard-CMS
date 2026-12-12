import {
  type RolePermissions,
  type WorkspaceRole,
} from "@/types/content";
import { emptyPermissions, normalizePermissions } from "@/lib/permissions";
import { apiRequest } from "./client";

type RoleResponse = {
  id: string;
  name: string;
  description?: string;
  permissions?: Record<string, string[]>;
  system?: boolean;
  userCount?: number;
};

export type RoleInput = {
  name: string;
  description?: string;
  permissions: RolePermissions;
};

function toRole(raw: RoleResponse): WorkspaceRole {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || undefined,
    permissions: normalizePermissions(raw.permissions ?? {}) ?? emptyPermissions(),
    system: raw.system === true,
    userCount: typeof raw.userCount === "number" ? raw.userCount : undefined,
  };
}

function toBody(input: RoleInput) {
  return {
    name: input.name,
    description: input.description ?? "",
    permissions: input.permissions,
  };
}

/** GET /admin/roles */
export async function listRoles(): Promise<WorkspaceRole[]> {
  const data = await apiRequest<RoleResponse[]>("/admin/roles");
  return (data ?? []).map(toRole);
}

/** POST /admin/roles; the backend derives the role code from the name. */
export async function createRole(input: RoleInput): Promise<WorkspaceRole> {
  const data = await apiRequest<RoleResponse>("/admin/roles", {
    method: "POST",
    body: toBody(input),
  });
  return toRole(data);
}

/** PUT /admin/roles/{code} */
export async function updateRole(
  code: string,
  input: RoleInput,
): Promise<WorkspaceRole> {
  const data = await apiRequest<RoleResponse>(
    `/admin/roles/${encodeURIComponent(code)}`,
    { method: "PUT", body: toBody(input) },
  );
  return toRole(data);
}

/** DELETE /admin/roles/{code} */
export async function deleteRole(code: string): Promise<void> {
  await apiRequest<void>(`/admin/roles/${encodeURIComponent(code)}`, {
    method: "DELETE",
  });
}
