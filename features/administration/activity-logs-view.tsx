"use client";

import { useState } from "react";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { StatusBadge } from "@/components/shared/status-badge";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";

export function ActivityLogsView() {
  const { logs, entries, config } = useWorkspace();
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState("");
  const [dialog, setDialog] = useState("");
  const now = useNow();

  const events = [
    ...logs,
    ...entries.map(
      (entry) =>
        `${userName(entry.authorId)} ${entry.status === "Published" ? "published" : "updated"} ${entry.title} · ${formatRelativeTime(entry.updatedAt, now)}`,
    ),
  ].filter((event) => event.toLowerCase().includes(search.toLowerCase()));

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
            onChange={(event) =>
              setSearch(
                event.target.value === "All users" ? "" : event.target.value,
              )
            }
            defaultValue="All users"
          >
            {[
              { id: "All users", name: "All users" },
              ...config.users.map((user) => ({ id: user.id, name: user.name })),
            ].map((actor) => (
              <option key={actor.id} value={actor.name}>
                {actor.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          {events.map((event, index) => (
            <button
              key={`${event}-${index}`}
              type="button"
              onClick={() => {
                setDetail(event);
                setDialog("Activity details");
              }}
              className="flex min-h-20 w-full items-center gap-4 border-t border-line px-5 text-start hover:bg-elevated"
            >
              <span className="rounded-lg bg-brand-soft p-2 text-brand">
                <Icon name="activity" size={17} />
              </span>
              <span className="flex-1 text-sm">
                {event}
                <span className="mt-1 block text-xs text-subtle">
                  Content · Local workspace event
                </span>
              </span>
              <StatusBadge status="Succeeded" />
              <Icon name="chevron" size={15} />
            </button>
          ))}
        </div>

        {events.length === 0 && (
          <p className="border-t border-line p-8 text-center text-sm text-subtle">
            No activity matches “{search}”.
          </p>
        )}

        <div className="border-t border-line p-4 text-xs text-subtle">
          {events.length} records · Local prototype
        </div>
      </Panel>

      {dialog === "Activity details" && (
        <Modal
          title="Activity details"
          open
          onOpenChange={() => setDialog("")}
        >
          <div className="space-y-4">
            <StatusBadge
              status={detail.includes("500") ? "Failed" : "Succeeded"}
            />
            <p className="text-sm leading-6">{detail}</p>
            <pre className="overflow-auto rounded-lg bg-canvas p-4 text-xs leading-6">
              {JSON.stringify(
                {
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
