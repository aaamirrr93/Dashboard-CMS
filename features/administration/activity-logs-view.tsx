"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { StatusBadge } from "@/components/shared/status-badge";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { listActivityLogs } from "@/lib/api/activity-logs";
import { authErrorMessage } from "@/lib/auth-store";
import { formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { ActivityLog } from "@/types/content";

type ActivityRow = {
  key: string;
  title: string;
  subtitle: string;
  detail: string;
  log?: ActivityLog;
};

export function ActivityLogsView() {
  const { mode, logs, entries, config } = useWorkspace();
  const http = mode === "http";
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
  const [search, setSearch] = useState("");
  const [actorId, setActorId] = useState("");
  const [remoteLogs, setRemoteLogs] = useState<ActivityLog[]>([]);
  const [loadedActor, setLoadedActor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [detail, setDetail] = useState<ActivityRow | null>(null);
  const [dialog, setDialog] = useState("");
  const now = useNow();

  useEffect(() => {
    if (!http) return;
    let alive = true;
    listActivityLogs({
      actorId: actorId || undefined,
      page: 1,
      size: 100,
      sort: "createdAt,desc",
    })
      .then((rows) => {
        if (!alive) return;
        setRemoteLogs(rows);
        setLoadError("");
        setLoadedActor(actorId);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setRemoteLogs([]);
        setLoadError(authErrorMessage(error));
        setLoadedActor(actorId);
      });
    return () => {
      alive = false;
    };
  }, [http, actorId]);

  // The list is loading until the response for the current actor arrives.
  const loading = http && loadedActor !== actorId;

  const needle = search.toLowerCase();
  const remoteRows: ActivityRow[] = remoteLogs
    .filter((log) =>
      `${log.actorLabel} ${log.action} ${log.summary} ${log.entityType}`
        .toLowerCase()
        .includes(needle),
    )
    .map((log) => ({
      key: log.id,
      title: log.summary,
      subtitle: `${log.actorLabel} · ${log.action} · ${log.entityType}${log.entityId ? ` ${log.entityId}` : ""} · ${formatRelativeTime(log.createdAt, now)}`,
      detail: log.summary,
      log,
    }));

  const localEvents = [
    ...logs,
    ...entries.map(
      (entry) =>
        `${userName(entry.authorId)} ${entry.status === "Published" ? "published" : "updated"} ${entry.title} · ${formatRelativeTime(entry.updatedAt, now)}`,
    ),
  ]
    .filter((event) => event.toLowerCase().includes(needle))
    .map((event, index) => ({
      key: `${event}-${index}`,
      title: event,
      subtitle: "Content · Local workspace event",
      detail: event,
    }));

  const events: ActivityRow[] = http ? remoteRows : localEvents;

  return (
    <>
      <PageHeader
        title="Activity Logs"
        eyebrow="Administration"
        description="A clear trail of changes across your workspace."
      />

      <Panel>
        <div className="flex flex-wrap gap-3 p-4">
          <div className="flex-1">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search activity..."
            />
          </div>
          <select
            aria-label="Actor filter"
            className="min-h-11 w-auto rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
            onChange={(event) => {
              setLoadError("");
              setActorId(event.target.value);
            }}
            value={actorId}
          >
            {[
              { id: "", name: "All users" },
              ...config.users.map((user) => ({ id: user.id, name: user.name })),
            ].map((actor) => (
              <option key={actor.id || "all"} value={actor.id}>
                {actor.name}
              </option>
            ))}
          </select>
        </div>

        {loadError && (
          <div
            role="alert"
            className="border-t border-line p-4 text-sm text-red-700 dark:text-red-300"
          >
            {loadError}
          </div>
        )}

        <div>
          {events.map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={() => {
                setDetail(row);
                setDialog("Activity details");
              }}
              className="flex min-h-20 w-full items-center gap-4 border-t border-line px-5 text-start hover:bg-elevated"
            >
              <span className="rounded-lg bg-brand-soft p-2 text-brand">
                <Icon name="activity" size={17} />
              </span>
              <span className="flex-1 text-sm">
                {row.title}
                <span className="mt-1 block text-xs text-subtle">
                  {row.subtitle}
                </span>
              </span>
              <StatusBadge status="Succeeded" />
              <Icon name="chevron" size={15} />
            </button>
          ))}
        </div>

        {!loading && events.length === 0 && (
          <p className="border-t border-line p-8 text-center text-sm text-subtle">
            {loadError ? "Activity could not be loaded." : `No activity matches “${search}”.`}
          </p>
        )}

        <div className="border-t border-line p-4 text-xs text-subtle">
          {http
            ? loading
              ? "Loading activity..."
              : `${events.length} records`
            : `${events.length} records · Local prototype`}
        </div>
      </Panel>

      {dialog === "Activity details" && detail && (
        <Modal
          title="Activity details"
          open
          onOpenChange={() => setDialog("")}
        >
          <div className="space-y-4">
            <StatusBadge status="Succeeded" />
            <p className="text-sm leading-6">{detail.title}</p>
            <pre className="overflow-auto rounded-lg bg-canvas p-4 text-xs leading-6">
              {JSON.stringify(
                detail.log
                  ? {
                      id: detail.log.id,
                      actor: detail.log.actorLabel,
                      actorId: detail.log.actorId,
                      action: detail.log.action,
                      entityType: detail.log.entityType,
                      entityId: detail.log.entityId,
                      summary: detail.log.summary,
                      metadata: detail.log.metadata,
                      createdAt: detail.log.createdAt,
                    }
                  : {
                      event: "content.updated",
                      actor: "Alex Morgan",
                      resource: "Content entry",
                      result: "Completed",
                      credentials: "[redacted]",
                    },
                null,
                2,
              )}
            </pre>
          </div>
        </Modal>
      )}
    </>
  );
}
