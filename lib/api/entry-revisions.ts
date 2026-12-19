import type { ContentValues, EntryStatus } from "@/types/content";
import { apiRequest } from "./client";

export type EntryRevisionSummary = {
  version: number;
  schemaVersion: number;
  status: EntryStatus;
  createdBy: string;
  createdAt: string;
  note?: string | null;
};

export type EntryRevisionDetail = EntryRevisionSummary & {
  data: ContentValues;
};

/** GET /admin/entries/{id}/revisions; immutable summaries, newest first. */
export async function listEntryRevisions(
  id: string,
): Promise<EntryRevisionSummary[]> {
  const rows = await apiRequest<EntryRevisionSummary[]>(
    `/admin/entries/${encodeURIComponent(id)}/revisions`,
  );
  return rows ?? [];
}

/** GET /admin/entries/{id}/revisions/{version}; one stored snapshot. */
export async function getEntryRevision(
  id: string,
  version: number,
): Promise<EntryRevisionDetail> {
  const dto = await apiRequest<EntryRevisionDetail>(
    `/admin/entries/${encodeURIComponent(id)}/revisions/${version}`,
  );
  return {
    version: dto.version,
    schemaVersion: dto.schemaVersion,
    status: dto.status ?? "Draft",
    createdBy: dto.createdBy ?? "",
    createdAt: dto.createdAt ?? new Date().toISOString(),
    data: dto.data ?? {},
    ...(dto.note !== undefined ? { note: dto.note } : {}),
  };
}
