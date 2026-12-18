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
import { createId } from "@/lib/content/values";
import { formatDateTime } from "@/lib/format";
import type { Webhook, WebhookDelivery } from "@/types/content";

/** Deliveries are capped so a long-lived local workspace cannot grow without bound. */
const MAX_DELIVERIES = 50;

const events = [
  "content.created",
  "content.updated",
  "content.published",
  "content.unpublished",
  "media.uploaded",
];

export function WebhooksView() {
  const {
    mode,
    webhooks,
    setWebhooks,
    notify,
    can,
    createWebhook,
    testWebhook,
    redeliverWebhook,
    refreshWebhooks,
  } = useWorkspace();
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detailId, setDetailId] = useState("");
  const [deliveryId, setDeliveryId] = useState("");
  const [secret, setSecret] = useState("");
  const [secretFor, setSecretFor] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "content.published",
  ]);

  const detail = webhooks.find((webhook) => webhook.id === detailId);
  const delivery = detail?.deliveries.find(
    (item) => item.id === deliveryId,
  );
  const visible = webhooks.filter((webhook) =>
    webhook.name.toLowerCase().includes(search.toLowerCase()),
  );

  const latestDelivery = (webhook: Webhook) => webhook.deliveries[0];

  function recordDelivery(
    webhookId: string,
    event: string,
    succeeded: boolean,
  ): WebhookDelivery {
    const next: WebhookDelivery = {
      id: createId(),
      event,
      statusCode: succeeded ? 200 : 500,
      succeeded,
      attemptedAt: new Date().toISOString(),
      ...(succeeded ? {} : { error: "Destination unavailable" }),
    };
    void setWebhooks((current) =>
      current.map((webhook) =>
        webhook.id === webhookId
          ? {
              ...webhook,
              deliveries: [next, ...webhook.deliveries].slice(0, MAX_DELIVERIES),
            }
          : webhook,
      ),
    );
    return next;
  }

  function evaluate(webhook: Webhook) {
    const latest = latestDelivery(webhook);
    if (!webhook.enabled) return "Inactive";
    return latest && !latest.succeeded ? "Failed" : "Active";
  }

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
          disabled={!can("webhooks", "create")}
          onClick={() => {
            setSelectedEvents(["content.published"]);
            setDialog("Create webhook");
          }}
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
            {visible.map((webhook) => {
              const latest = latestDelivery(webhook);
              return (
                <TableRow key={webhook.id} className="border-line hover:bg-elevated">
                  <TableCell className="px-5 py-5">
                    <button
                      type="button"
                      className="flex items-center gap-3 text-start"
                      onClick={() => {
                        setDetailId(webhook.id);
                        setDeliveryId("");
                        setDialog("Delivery history");
                      }}
                    >
                      <span className="rounded-lg bg-brand-soft p-2 text-brand">
                        <Icon name="webhook" size={19} />
                      </span>
                      <span className="font-medium">
                        {webhook.name}
                        <span className="mt-1 block text-xs font-normal text-subtle">
                          {webhook.url}
                        </span>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="px-5">
                    <code className="text-xs">{webhook.events[0] ?? "—"}</code>
                    {webhook.events.length > 1 && (
                      <span className="ms-1 text-xs text-subtle">
                        +{webhook.events.length - 1}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-5 text-xs">
                    {latest
                      ? `${latest.statusCode ?? "—"} · ${latest.succeeded ? "OK" : "Failed"}`
                      : "No deliveries"}
                  </TableCell>
                  <TableCell className="px-5">
                    <StatusBadge status={evaluate(webhook)} />
                  </TableCell>
                  <TableCell className="pe-4">
                    <button
                      type="button"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                      aria-label={`Manage ${webhook.name}`}
                      onClick={() => {
                        setDetailId(webhook.id);
                        setDeliveryId("");
                        setDialog("Delivery history");
                      }}
                    >
                      <Icon name="more" size={18} />
                    </button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        <div className="border-t border-line p-4 text-xs text-subtle">
          {visible.length} records · Local prototype
        </div>
      </Panel>

      {dialog === "Delivery history" && detail && (
        <Modal title="Delivery history" open onOpenChange={() => setDialog("")}>
          <div className="space-y-5">
            <h3 className="font-semibold">{detail.name}</h3>
            <p className="text-sm text-subtle">
              Signing secret:{" "}
              <code className="text-xs text-ink">{detail.secretPrefix}…</code>
            </p>
            {secret && secretFor === detail.id && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                Copy this signing secret now. It is shown once:{" "}
                <code className="break-all text-ink">{secret}</code>
              </div>
            )}
            <p className="text-sm text-subtle">
              Created {formatDateTime(detail.createdAt)}
            </p>
            {detail.deliveries.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDeliveryId(item.id);
                  setDialog("Delivery details");
                }}
                className="flex min-h-16 w-full items-center justify-between rounded-lg border border-line p-3 text-start"
              >
                <span>
                  <code className="text-xs">{item.event}</code>
                  <span className="mt-1 block text-xs text-subtle">
                    {formatDateTime(item.attemptedAt)} · Attempt{" "}
                    {detail.deliveries.length - index}
                  </span>
                </span>
                <StatusBadge
                  status={item.succeeded ? "Succeeded" : "Failed"}
                />
              </button>
            ))}
            {detail.deliveries.length === 0 && (
              <p className="text-sm text-subtle">No deliveries yet.</p>
            )}
            <Button
              variant="app"
              size="app"
              onClick={async () => {
                if (mode === "http") {
                  try {
                    await testWebhook(detail.id);
                    notify(
                      "Test ping enqueued. Delivery history refreshes when the worker sends it.",
                    );
                    setDialog("Delivery history");
                    for (const delay of [2000, 5000, 10000, 20000, 35000]) {
                      setTimeout(() => void refreshWebhooks(), delay);
                    }
                  } catch {
                    // The workspace store already reports the error through a toast.
                  }
                  return;
                }
                recordDelivery(
                  detail.id,
                  detail.events[0] ?? "content.published",
                  true,
                );
                notify(
                  `Test simulated at ${new Date().toLocaleTimeString()}. No external request sent.`,
                );
              }}
            >
              <Icon name="arrow" size={16} />
              Test webhook
            </Button>
          </div>
        </Modal>
      )}

      {dialog === "Delivery details" && detail && delivery && (
        <Modal title="Delivery details" open onOpenChange={() => setDialog("")}>
          <div className="space-y-4">
            <StatusBadge
              status={delivery.succeeded ? "Succeeded" : "Failed"}
            />
            <p className="text-sm leading-6">
              {delivery.statusCode ?? "—"} ·{" "}
              {delivery.succeeded
                ? "Completed"
                : (delivery.error ?? "Destination unavailable")}
            </p>
            <p className="text-xs text-subtle">
              {formatDateTime(delivery.attemptedAt)}
            </p>
            <pre className="overflow-auto rounded-lg bg-canvas p-4 text-xs leading-6">
              {JSON.stringify(
                {
                  event: delivery.event,
                  status: delivery.statusCode,
                  succeeded: delivery.succeeded,
                  attempt: delivery.attempt ?? 1,
                  error: delivery.error ?? null,
                  durationMs: delivery.durationMs ?? null,
                },
                null,
                2,
              )}
            </pre>
            {(mode === "http" || !delivery.succeeded) && (
              <Button
                variant="app"
                size="app"
                onClick={async () => {
                  if (mode === "http") {
                    try {
                      await redeliverWebhook(delivery.id);
                      notify(
                        "Redelivery enqueued. History refreshes when the worker sends it.",
                      );
                      setDialog("Delivery history");
                      for (const delay of [2000, 5000, 10000, 20000, 35000]) {
                        setTimeout(() => void refreshWebhooks(), delay);
                      }
                    } catch {
                      // The workspace store already reports the error through a toast.
                    }
                    return;
                  }
                  recordDelivery(detail.id, delivery.event, true);
                  notify(
                    `Simulated retry at ${new Date().toLocaleTimeString()}. No network request sent.`,
                  );
                  setDialog("Delivery history");
                }}
              >
                {mode === "http" ? "Redeliver" : "Retry delivery (demo)"}
              </Button>
            )}
          </div>
        </Modal>
      )}

      {dialog === "Create webhook" && (
        <ConfirmDialog
          title="Create webhook"
          open
          onOpenChange={() => setDialog("")}
          description="Signing secrets must be configured server-side; only a prefix is stored in this preview."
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
          ]}
          onSubmit={async (values) => {
            try {
              const result = await createWebhook({
                name: values.name,
                url: values.url,
                events: selectedEvents,
                enabled: true,
              });
              setDetailId(result.webhook.id);
              setSecret(result.secret ?? "");
              setSecretFor(result.webhook.id);
              notify(`${values.name} created`);
            } catch {
              // The workspace store already reports the error through a toast.
            }
          }}
        >
          <div className="space-y-3">
            <p className="text-sm font-medium">Subscribed events</p>
            {events.map((event) => (
              <CheckboxField
                key={event}
                label={event}
                checked={selectedEvents.includes(event)}
                onChange={(checked) =>
                  setSelectedEvents((current) =>
                    checked
                      ? Array.from(new Set([...current, event]))
                      : current.filter((item) => item !== event),
                  )
                }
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
