"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { CheckboxField } from "@/components/shared/form-field";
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

const events = [
  "content.created",
  "content.updated",
  "content.published",
  "content.unpublished",
  "media.uploaded",
];

export function WebhooksView() {
  const { notify } = useWorkspace();
  const [webhooks, setWebhooks] = useState([
    "Rebuild production",
    "Search index sync",
    "Notify editorial team",
  ]);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detail, setDetail] = useState("");
  const [delivery, setDelivery] = useState("");

  const visible = webhooks.filter((name) =>
    name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <>
      <PageHeader
        title="Webhooks"
        eyebrow="Administration"
        description="Keep your applications in sync with content events."
      >
        <Button
          variant="brand"
          size="app"
          onClick={() => setDialog("Create webhook")}
        >
          <Icon name="plus" size={16} />
          Create webhook
        </Button>
      </PageHeader>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search webhooks..."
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

        <Table>
          <TableHeader>
            <TableRow className="border-line bg-canvas hover:bg-canvas">
              {["Endpoint", "Subscribed events", "Last delivery", "Status", ""].map(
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
            {visible.map((name, index) => (
              <TableRow key={name} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-start"
                    onClick={() => {
                      setDetail(name);
                      setDialog("Delivery history");
                    }}
                  >
                    <span className="rounded-lg bg-brand-soft p-2 text-brand">
                      <Icon name="webhook" size={19} />
                    </span>
                    <span className="font-medium">
                      {name}
                      <span className="mt-1 block text-xs font-normal text-subtle">
                        https://api.example.com/hooks/{index + 1}
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5">
                  <code className="text-xs">content.published</code>
                </TableCell>
                <TableCell className="px-5 text-xs">
                  {index === 1 ? "500 · Failed" : "200 · OK"}
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge status={index === 1 ? "Failed" : "Active"} />
                </TableCell>
                <TableCell className="pe-4">
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    aria-label={`Manage ${name}`}
                    onClick={() => {
                      setDetail(name);
                      setDialog("Delivery history");
                    }}
                  >
                    <Icon name="more" size={18} />
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="border-t border-line p-4 text-xs text-subtle">
          {visible.length} records · Local prototype
        </div>
      </Panel>

      {dialog === "Delivery history" && (
        <Modal title="Delivery history" open onOpenChange={() => setDialog("")}>
          <div className="space-y-5">
            <h3 className="font-semibold">{detail}</h3>
            {[
              "200 · OK",
              "500 · Destination unavailable",
              "200 · OK",
            ].map((entry, index) => (
              <button
                key={index}
                type="button"
                onClick={() => {
                  setDelivery(entry);
                  setDialog("Delivery details");
                }}
                className="flex min-h-16 w-full items-center justify-between rounded-lg border border-line p-3 text-start"
              >
                <span>
                  <code className="text-xs">content.published</code>
                  <span className="mt-1 block text-xs text-subtle">
                    October 21, 2025 · Attempt 1
                  </span>
                </span>
                <StatusBadge
                  status={index === 1 ? "Failed" : "Succeeded"}
                />
              </button>
            ))}
            <Button
              variant="app"
              size="app"
              onClick={() => setDialog("Test webhook")}
            >
              <Icon name="arrow" size={16} />
              Test webhook
            </Button>
          </div>
        </Modal>
      )}

      {dialog === "Delivery details" && (
        <Modal title="Delivery details" open onOpenChange={() => setDialog("")}>
          <div className="space-y-4">
            <StatusBadge
              status={delivery.includes("500") ? "Failed" : "Succeeded"}
            />
            <p className="text-sm leading-6">{delivery}</p>
            <pre className="overflow-auto rounded-lg bg-canvas p-4 text-xs leading-6">
              {JSON.stringify(
                {
                  event: "content.updated",
                  actor: "Alex Morgan",
                  resource: "Content entry",
                  result: delivery.includes("500")
                    ? "Destination unavailable"
                    : "Completed",
                  credentials: "[redacted]",
                },
                null,
                2,
              )}
            </pre>
            {delivery.includes("500") && (
              <Button
                variant="app"
                size="app"
                onClick={() => {
                  notify(
                    `Simulated retry at ${new Date().toLocaleTimeString()}. No network request sent.`,
                  );
                  setDialog("");
                }}
              >
                Retry delivery (demo)
              </Button>
            )}
          </div>
        </Modal>
      )}

      {dialog === "Test webhook" && (
        <ConfirmDialog
          title="Test webhook"
          open
          onOpenChange={() => setDialog("")}
          description="Simulate a content.published delivery. No external request will be made."
          confirmLabel="Confirm"
          onSubmit={() =>
            notify(
              `Test simulated at ${new Date().toLocaleTimeString()}. No external request sent.`,
            )
          }
        />
      )}

      {dialog === "Create webhook" && (
        <ConfirmDialog
          title="Create webhook"
          open
          onOpenChange={() => setDialog("")}
          description="Signing secrets must be configured server-side; none are collected in this preview."
          confirmLabel="Save changes"
          fields={[
            {
              name: "name",
              label: "Name",
              required: true,
              placeholder: "e.g. Deploy preview",
            },
            {
              name: "url",
              label: "Endpoint URL",
              type: "url",
              required: true,
              placeholder: "https://api.example.com/webhooks",
            },
            {
              name: "description",
              label: "Description",
              type: "textarea",
              placeholder: "Add a short description...",
            },
          ]}
          onSubmit={(values) => {
            setWebhooks((current) => [...current, values.name]);
            notify(`${values.name} created for this session`);
          }}
        >
          <div className="space-y-3">
            <p className="text-sm font-medium">Subscribed events</p>
            {events.map((event) => (
              <CheckboxField
                key={event}
                label={event}
                checked={event === "content.published"}
              />
            ))}
          </div>
        </ConfirmDialog>
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search webhooks by name."
          confirmLabel="Apply filter"
          fields={[{ name: "query", label: "Search by name", defaultValue: search }]}
          onSubmit={(values) => setSearch(values.query)}
        />
      )}
    </>
  );
}
