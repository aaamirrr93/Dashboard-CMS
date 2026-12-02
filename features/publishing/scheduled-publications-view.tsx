"use client";

import { useState } from "react";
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
import type { Entry, EntryStatus } from "@/types/content";

const timezones = ["UTC", "America/New_York", "Asia/Tehran"];

export function ScheduledPublicationsView() {
  const { entries, schemas, setEntries, notify } = useWorkspace();
  const [search, setSearch] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [scheduledDate, setScheduledDate] = useState("");
  const [dialog, setDialog] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const schemaName = (schemaId: string) =>
    schemas.find((schema) => schema.id === schemaId)?.name ?? schemaId;

  const rows = entries.filter(
    (entry) =>
      entry.status === "Scheduled" &&
      entry.title.toLowerCase().includes(search.toLowerCase()),
  );
  const selected = entries.find((entry) => entry.id === selectedId);
  const dateValueFor = (entry: Entry | undefined) => {
    if (!entry) return "";
    const schema = schemas.find((item) => item.id === entry.type);
    const field = schema?.fields.find(
      (item) => item.type === "DateTime" || item.type === "Date",
    );
    const value = field ? entry.data[field.key] : undefined;
    const iso =
      typeof value === "string" && value ? value : entry.updatedAt;
    return iso ? iso.slice(0, 16) : "";
  };

  function changeStatus(status: EntryStatus) {
    void setEntries((current) =>
      current.map((entry) =>
        entry.id === selectedId
          ? { ...entry, status, updatedAt: new Date().toISOString() }
          : entry,
      ),
    );
    notify(`Entry ${status.toLowerCase()} locally`);
    setDialog("");
  }

  function formatScheduled(entry: Entry) {
    const value = dateValueFor(entry);
    if (!value) return "Not scheduled";
    return new Date(value).toLocaleString("en-US", {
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
        description="The right content, at the right time. All times shown in UTC."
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
            {rows.map((entry) => (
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
                      {schemaName(entry.type)} · Version 1 · {entry.locale}
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5">Publish</TableCell>
                <TableCell className="px-5 text-xs">
                  {formatScheduled(entry)}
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

        {rows.length === 0 && (
          <EmptyState
            title="No upcoming publications"
            description="New items will appear here as your content moves through the publishing workflow."
          />
        )}

        <div className="border-t border-line p-4 text-xs text-subtle">
          {rows.length} scheduled actions · Local prototype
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
              Targets draft version 1. No worker is connected in this prototype;
              scheduled publication does not execute automatically.
            </p>
            <div className="flex justify-between gap-3">
              <Button
                variant="danger"
                size="app"
                onClick={() => setDialog("Cancel schedule")}
              >
                Cancel schedule
              </Button>
              <Button
                variant="brand"
                size="app"
                onClick={() => {
                  setDialog("");
                  notify("Schedule updated locally");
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
          onSubmit={() => changeStatus("Draft")}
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
