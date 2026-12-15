"use client";

import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/shared/avatar";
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
import { formatContentValue } from "@/lib/content/values";
import { formatDate } from "@/lib/format";
import type { EntryAction } from "@/lib/content/repository";
import type { Entry } from "@/types/content";

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return `${error.code}: ${error.report}`;
  return error instanceof Error && error.message
    ? error.message
    : "The publishing action failed.";
}

export function ReviewQueueView() {
  const {
    schemas,
    config,
    notify,
    can,
    listPublishingQueue,
    setEntryStatus,
  } = useWorkspace();
  const [rows, setRows] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
  const schemaName = (schemaId: string) =>
    schemas.find((schema) => schema.id === schemaId)?.name ?? schemaId;

  const refresh = useCallback(async () => {
    try {
      setRows(await listPublishingQueue("review"));
      setError("");
    } catch (caught) {
      setError(messageFor(caught));
    }
  }, [listPublishingQueue]);

  useEffect(() => {
    let active = true;
    listPublishingQueue("review")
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
  const canApprove =
    can("publishing", "approve") || can("content", "approve");
  const canReject = can("publishing", "approve");

  async function transition(
    action: EntryAction,
    reason: string,
    success: string,
  ) {
    if (!selectedId) return;
    setBusy(true);
    try {
      await setEntryStatus(
        selectedId,
        action,
        reason ? { reason } : undefined,
      );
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

  return (
    <>
      <PageHeader
        title="Review Queue"
        eyebrow="Publishing"
        description="Give great content the final review it deserves."
      />

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search review queue..."
            />
          </div>
          <Button
            variant="app"
            size="app"
            onClick={() => setDialog("Filter records")}
          >
            <Icon name="filter" size={16} />
            Filters
          </Button>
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
              {[
                "Content",
                "Submitted by",
                "Submitted",
                "Workflow stage",
                "Version",
                "",
              ].map((heading, index) => (
                <TableHead
                  key={index}
                  className="px-5 py-3.5 text-start font-medium"
                >
                  {heading}
                </TableHead>
              ))}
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
                      setDialog("Review content");
                    }}
                    className="text-start font-medium"
                  >
                    {entry.title}
                    <span className="mt-1 block text-xs font-normal text-subtle">
                      {schemaName(entry.type)} · {entry.locale}
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5">
                  <span className="flex items-center gap-2">
                    <Avatar name={userName(entry.authorId)} small />
                    {userName(entry.authorId)}
                  </span>
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {formatDate(entry.updatedAt)}
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge status={entry.status} />
                </TableCell>
                <TableCell className="px-5 text-xs">v{entry.version}</TableCell>
                <TableCell className="pe-4">
                  <Button
                    variant="app"
                    size="app"
                    onClick={() => {
                      setSelectedId(entry.id);
                      setDialog("Review content");
                    }}
                  >
                    Open review
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {visible.length === 0 && (
          <EmptyState
            title="You’re all caught up"
            description="New items will appear here as your content moves through the publishing workflow."
          />
        )}

        <div className="border-t border-line p-4 text-xs text-subtle">
          {visible.length} entries awaiting review
        </div>
      </Panel>

      {dialog === "Review content" && (
        <Modal title="Review content" open onOpenChange={() => setDialog("")}>
          <div className="space-y-5">
            <StatusBadge status="In Review" />
            <h3 className="text-xl font-semibold">{selected?.title}</h3>
            <p className="text-sm leading-7 text-subtle">
              {formatContentValue(selected?.data.summary) ||
                "This content version has been submitted for editorial review."}
            </p>
            <div className="rounded-lg bg-canvas p-4 text-sm">
              <p>
                Version {selected?.version ?? 1} · Submitted by{" "}
                {selected ? userName(selected.authorId) : "Unknown user"}
              </p>
              <p className="mt-2 text-xs text-subtle">
                Locale {selected?.locale ?? "en"} · Editorial approval
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="danger"
                size="app"
                disabled={busy || !canReject}
                onClick={() => setDialog("Reject content")}
              >
                Reject
              </Button>
              <Button
                variant="brand"
                size="app"
                disabled={busy || !canApprove}
                onClick={() =>
                  void transition(
                    "approve",
                    "",
                    "Entry approved and published",
                  )
                }
              >
                Approve version
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {dialog === "Reject content" && (
        <ConfirmDialog
          title="Reject content"
          open
          onOpenChange={() => setDialog("")}
          description="Explain what needs to change. The entry returns to draft so the author can revise it."
          confirmLabel="Reject and return to draft"
          danger
          fields={[
            {
              name: "reason",
              label: "Rejection reason",
              type: "textarea",
              required: true,
              placeholder: "Explain what needs to change...",
            },
          ]}
          onSubmit={(values) =>
            void transition(
              "reject",
              typeof values.reason === "string" ? values.reason : "",
              "Entry returned to draft",
            )
          }
        />
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search the review queue by content title."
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
