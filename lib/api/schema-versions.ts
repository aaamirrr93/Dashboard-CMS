import { apiRequest } from "./client";

export type SchemaVersionSummary = {
  version: number;
  createdAt: string;
};

export type SchemaSnapshotField = {
  key?: string;
  name?: string;
  type?: string;
};

export type SchemaVersionDetail = {
  version: number;
  snapshot: {
    name?: string;
    api?: string;
    apiId?: string;
    description?: string;
    fields?: SchemaSnapshotField[];
    [key: string]: unknown;
  };
  createdAt: string;
};

/** GET /admin/content-types/{uid}/versions; stored schema history. */
export async function listSchemaVersions(
  uid: string,
): Promise<SchemaVersionSummary[]> {
  const rows = await apiRequest<SchemaVersionSummary[]>(
    `/admin/content-types/${encodeURIComponent(uid)}/versions`,
  );
  return rows ?? [];
}

/** GET /admin/content-types/{uid}/versions/{version}; stored snapshot document. */
export async function getSchemaVersion(
  uid: string,
  version: number,
): Promise<SchemaVersionDetail> {
  const dto = await apiRequest<SchemaVersionDetail>(
    `/admin/content-types/${encodeURIComponent(uid)}/versions/${version}`,
  );
  return {
    version: dto.version,
    snapshot: dto.snapshot ?? {},
    createdAt: dto.createdAt ?? new Date().toISOString(),
  };
}
