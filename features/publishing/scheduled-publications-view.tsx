"use client";

import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { ApiError } from "@/lib/api/client";
import type { EntryAction } from "@/lib/content/repository";
import type { Entry } from "@/types/content";

const timezones = ["UTC", "America/New_York", "Asia/Tehran"];

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return `${error.code}: ${error.report}`;
  return error instanceof Error && error.message
    ? error.message
    : "The publishing action failed.";
}

export function ScheduledPublicationsView() {
  const {
    schemas,
    notify,
    can,
    listPublishingQueue,
    setEntryStatus,
  } = useWorkspace();
  const [rows, setRows] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [scheduledDate, setScheduledDate] = useState("");
  const [dialog, setDialog] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const schemaName = (schemaId: string) =>
    schemas.find((schema) => schema.id === schemaId)?.name ?? schemaId;

  const refresh = useCallback(async () => {
    try {
      setRows(await listPublishingQueue("scheduled"));
      setError("");
    } catch (caught) {
      setError(messageFor(caught));
    }
  }, [listPublishingQueue]);

  useEffect(() => {
    let active = true;
    listPublishingQueue("scheduled")
      .then((next) => {
        if (!active) return;
        setRows(next);
        setError("");
      })
      .catch((caught: unknown) => {
        if (active) setError(messageFor(caught));
      });
    return () => {
      active = false;
    };
  }, [listPublishingQueue]);

  const visible = rows.filter((entry) =>
    entry.title.toLowerCase().includes(search.toLowerCase()),
  );
  const selected = rows.find((entry) => entry.id === selectedId);
  const canSchedule = can("content", "publish");
  const dateValueFor = (entry: Entry | undefined) => {
    if (!entry) return "";
    const iso = entry.scheduledAt ?? entry.updatedAt;
    return iso ? iso.slice(0, 16) : "";
  };

  async function transition(
    action: EntryAction,
    options: { scheduledAt?: string } | undefined,
    success: string,
  ) {
    if (!selectedId) return;
    setBusy(true);
    try {
      await setEntryStatus(selectedId, action, options);
      await refresh();
      notify(success);
      setDialog("");
    } catch (caught) {
      setError(messageFor(caught));
      setDialog("");
    } finally {
      setBusy(false);
    }
  }

  function formatTime(iso: string | undefined) {
    if (!iso) return "Not scheduled";
    return new Date(iso).toLocaleString("en-US", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return (
    <>
      <PageHeader
        title="Scheduled Publications"
        eyebrow="Publishing"
        description="The right content, at the right time. The server time is shown in the selected zone."
      />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search scheduled publications..."
            />
          </div>
          <div className="flex gap-2">
            <select
              aria-label="Display timezone"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              className="min-h-11 w-auto rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
            >
              {timezones.map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </select>
            <Button
              variant="app"
              size="app"
              onClick={() => setDialog("Filter records")}
            >
              <Icon name="filter" size={16} />
              Filters
            </Button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-4 mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
          >
            {error}
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow className="border-line bg-canvas hover:bg-canvas">
              {["Content", "Action", `Scheduled (${timezone})`, "Status", ""].map(
                (heading, index) => (
                  <TableHead
                    key={index}
                    className="px-5 py-3.5 text-start font-medium"
                  >
                    {heading}
                  </TableHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((entry) => (
              <TableRow key={entry.id} className="border-line">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(entry.id);
                      setScheduledDate(dateValueFor(entry));
                      setDialog("Publication details");
                    }}
                    className="text-start font-medium"
                  >
                    {entry.title}
                    <span className="mt-1 block text-xs font-normal text-subtle">
                      {schemaName(entry.type)} · {entry.locale}
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5">Publish</TableCell>
                <TableCell className="px-5 text-xs">
                  {formatTime(entry.scheduledAt)}
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge status={entry.status} />
                </TableCell>
                <TableCell className="pe-4">
                  <Button
                    variant="app"
                    size="app"
                    onClick={() => {
                      setSelectedId(entry.id);
                      setScheduledDate(dateValueFor(entry));
                      setDialog("Publication details");
                    }}
                  >
                    Manage
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {visible.length === 0 && (
          <EmptyState
            title="No upcoming publications"
            description="New items will appear here as your content moves through the publishing workflow."
          />
        )}

        <div className="border-t border-line p-4 text-xs text-subtle">
          {visible.length} scheduled actions
        </div>
      </Panel>

      {dialog === "Publication details" && (
        <Modal
          title="Publication details"
          open
          onOpenChange={() => setDialog("")}
        >
          <div className="space-y-5">
            <h3 className="text-lg font-semibold">{selected?.title}</h3>
            <StatusBadge status="Scheduled" />
            <label className="block text-sm font-medium">
              Schedule date and time (UTC)
              <input
                type="datetime-local"
                aria-label="Schedule date and time"
                className="mt-2 min-h-11 w-full rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
                value={scheduledDate}
                onChange={(event) => setScheduledDate(event.target.value)}
              />
            </label>
            <p className="text-xs leading-5 text-subtle">
              Stored on the server:{" "}
              {formatTime(selected?.scheduledAt)}. The scheduler publishes the
              entry at that time.
            </p>
            <div className="flex justify-between gap-3">
              <Button
                variant="danger"
                size="app"
                disabled={busy || !canSchedule}
                onClick={() => setDialog("Cancel schedule")}
              >
                Cancel schedule
              </Button>
              <Button
                variant="brand"
                size="app"
                disabled={busy || !canSchedule}
                onClick={() => {
                  const time = Date.parse(
                    /Z$/i.test(scheduledDate)
                      ? scheduledDate
                      : `${scheduledDate}Z`,
                  );
                  if (Number.isNaN(time)) {
                    setError("Choose a publication date and time.");
                    return;
                  }
                  void transition(
                    "schedule",
                    { scheduledAt: new Date(time).toISOString() },
                    "Publication rescheduled",
                  );
                }}
              >
                Reschedule
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {dialog === "Cancel schedule" && (
        <ConfirmDialog
          title="Cancel schedule"
          open
          onOpenChange={() => setDialog("")}
          description="Cancel this scheduled publication? The entry returns to draft and remains available in the Content Manager."
          confirmLabel="Confirm"
          danger
          onSubmit={() =>
            void transition("cancelSchedule", undefined, "Schedule cancelled")
          }
        />
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search scheduled publications by content title."
          confirmLabel="Apply filter"
          fields={[
            {
              name: "query",
              label: "Search by name",
              defaultValue: search,
            },
          ]}
          onSubmit={(values) => setSearch(values.query)}
        />
      )}
    </>
  );
}
