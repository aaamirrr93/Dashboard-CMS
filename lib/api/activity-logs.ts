import type { ActivityLog } from "@/types/content";
import { apiRequest } from "./client";

type ActivityLogDto = {
  id: string;
  actorId?: string | null;
  actorLabel?: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
};

export type ActivityLogQuery = {
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
  sort?: string;
};

function toLog(dto: ActivityLogDto): ActivityLog {
  return {
    id: dto.id,
    actorId: dto.actorId ?? null,
    actorLabel: dto.actorLabel ?? "Unknown",
    action: dto.action,
    entityType: dto.entityType,
    entityId: dto.entityId ?? null,
    summary: dto.summary,
    metadata: dto.metadata ?? {},
    createdAt: dto.createdAt,
  };
}

/** GET /admin/activity-logs; returns the page rows (default 25, max 100). */
export async function listActivityLogs(
  query: ActivityLogQuery = {},
): Promise<ActivityLog[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const data = await apiRequest<ActivityLogDto[]>(
    `/admin/activity-logs${suffix}`,
  );
  return (data ?? []).map(toLog);
}
