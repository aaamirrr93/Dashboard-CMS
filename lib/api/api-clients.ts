import type { ApiClient, ApiClientStatus } from "@/types/content";
import { apiRequest } from "./client";

type ApiClientDto = {
  id: string;
  name: string;
  description?: string | null;
  scopes?: string[];
  status?: string;
  tokenPrefix?: string;
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  createdAt?: string;
  token?: string | null;
};

export type CreateApiClientInput = {
  name: string;
  description?: string;
  scopes: string[];
  expiresAt?: string;
};

export type UpdateApiClientInput = {
  name?: string;
  description?: string;
  scopes?: string[];
  status?: "Active" | "Inactive";
  expiresAt?: string;
};

export type ApiClientTokenResult = {
  client: ApiClient;
  /** Plaintext bearer token, returned once on create or rotate. */
  token?: string;
};

function toStatus(raw: string | undefined): ApiClientStatus {
  if (raw === "Inactive" || raw === "INACTIVE") return "Inactive";
  if (raw === "Revoked" || raw === "REVOKED") return "Revoked";
  return "Active";
}

export function toApiClient(dto: ApiClientDto): ApiClient {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description ?? "",
    scopes: dto.scopes ?? [],
    status: toStatus(dto.status),
    createdAt: dto.createdAt ?? new Date().toISOString(),
    expiresAt: dto.expiresAt ?? null,
    lastUsedAt: dto.lastUsedAt ?? null,
    tokenPrefix: dto.tokenPrefix ?? "fca_",
  };
}

/** GET /admin/api-clients; never includes tokens. */
export async function listApiClients(): Promise<ApiClient[]> {
  const rows = await apiRequest<ApiClientDto[]>("/admin/api-clients");
  return (rows ?? []).map(toApiClient);
}

/** POST /admin/api-clients; the token is returned once. */
export async function createApiClient(
  input: CreateApiClientInput,
): Promise<ApiClientTokenResult> {
  const body: Record<string, unknown> = {
    name: input.name,
    scopes: input.scopes,
  };
  if (input.description) body.description = input.description;
  if (input.expiresAt) body.expiresAt = input.expiresAt;
  const dto = await apiRequest<ApiClientDto>("/admin/api-clients", {
    method: "POST",
    body,
  });
  const result: ApiClientTokenResult = { client: toApiClient(dto) };
  if (dto.token) result.token = dto.token;
  return result;
}

/** PATCH /admin/api-clients/{id} */
export async function updateApiClient(
  id: string,
  input: UpdateApiClientInput,
): Promise<ApiClient> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.description !== undefined) body.description = input.description;
  if (input.scopes !== undefined) body.scopes = input.scopes;
  if (input.status !== undefined) body.status = input.status;
  if (input.expiresAt !== undefined) body.expiresAt = input.expiresAt;
  const dto = await apiRequest<ApiClientDto>(
    `/admin/api-clients/${encodeURIComponent(id)}`,
    { method: "PATCH", body },
  );
  return toApiClient(dto);
}

/** POST /admin/api-clients/{id}/rotate; returns the new token once. */
export async function rotateApiClientToken(
  id: string,
): Promise<ApiClientTokenResult> {
  const dto = await apiRequest<ApiClientDto>(
    `/admin/api-clients/${encodeURIComponent(id)}/rotate`,
    { method: "POST" },
  );
  const result: ApiClientTokenResult = { client: toApiClient(dto) };
  if (dto.token) result.token = dto.token;
  return result;
}

/** DELETE /admin/api-clients/{id}; marks the client Revoked and keeps the row. */
export async function revokeApiClient(id: string): Promise<void> {
  await apiRequest<void>(`/admin/api-clients/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
