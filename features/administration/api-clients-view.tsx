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
import { ApiError } from "@/lib/api/client";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";

const scopeOptions = [
  { id: "content:read", label: "Read published content" },
  { id: "media:read", label: "Read media" },
  { id: "menus:read", label: "Read menus" },
  { id: "settings:read", label: "Read public settings" },
  { id: "content:preview", label: "Preview draft content" },
];

export function ApiClientsView() {
  const {
    apiClients,
    mode,
    notify,
    can,
    createApiClient,
    updateApiClient,
    deleteApiClient,
    rotateApiClient,
  } = useWorkspace();
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detailId, setDetailId] = useState("");
  const [token, setToken] = useState("");
  const now = useNow();

  const detail = apiClients.find((client) => client.id === detailId);
  const visible = apiClients.filter((client) =>
    client.name.toLowerCase().includes(search.toLowerCase()),
  );

  function fail(error: unknown) {
    notify(
      error instanceof ApiError
        ? `${error.code}: ${error.report}`
        : error instanceof Error
          ? error.message
          : "The request failed.",
    );
  }

  function toggleScope(id: string, scope: string, checked: boolean) {
    const client = apiClients.find((item) => item.id === id);
    if (!client) return;
    if (!checked && client.scopes.length <= 1) {
      notify("At least one scope is required.");
      return;
    }
    const scopes = checked
      ? Array.from(new Set([...client.scopes, scope]))
      : client.scopes.filter((item) => item !== scope);
    void updateApiClient(id, { scopes }).catch(fail);
  }

  return (
    <>
      <PageHeader
        title="API Management"
        eyebrow="Administration"
        description="Securely connect your content to any application."
      >
        <Button
          variant="brand"
          size="app"
          disabled={!can("api-management", "create")}
          onClick={() => setDialog("Create API client")}
        >
          <Icon name="plus" size={16} />
          Create API client
        </Button>
      </PageHeader>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search api management..."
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
              {["Client", "Scopes", "Status", "Last used", ""].map(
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
            {visible.map((client) => (
              <TableRow key={client.id} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-start"
                    onClick={() => {
                      setDetailId(client.id);
                      setDialog("API client details");
                    }}
                  >
                    <span className="rounded-lg bg-brand-soft p-2 text-brand">
                      <Icon name="code" size={19} />
                    </span>
                    <span className="font-medium">
                      {client.name}
                      <span className="mt-1 block text-xs font-normal text-subtle">
                        {client.description || "Read-only content delivery"}
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5">
                  <span className="rounded bg-elevated px-2 py-1 text-xs">
                    {client.scopes[0] ?? "No scopes"}
                  </span>
                  {client.scopes.length > 1 && (
                    <span className="ms-1 text-xs text-subtle">
                      +{client.scopes.length - 1}
                    </span>
                  )}
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge status={client.status} />
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {formatRelativeTime(client.lastUsedAt, now)}
                </TableCell>
                <TableCell className="pe-4">
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    aria-label={`Manage ${client.name}`}
                    onClick={() => {
                      setDetailId(client.id);
                      setDialog("API client details");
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
          {visible.length} records{mode === "http" ? "" : " · Local prototype"}
        </div>
      </Panel>

      {dialog === "API client details" && detail && (
        <Modal title="API client details" open onOpenChange={() => setDialog("")}>
          <div className="space-y-5">
            <h3 className="text-xl font-semibold">{detail.name}</h3>
            <StatusBadge status={detail.status} />
            <div className="space-y-2 text-sm text-subtle">
              <p>Created {formatDate(detail.createdAt)}</p>
              <p>
                {detail.expiresAt
                  ? `Expires ${formatDate(detail.expiresAt)}`
                  : "No expiry configured"}
              </p>
              <p>Last used {formatRelativeTime(detail.lastUsedAt, now)}</p>
              <p>
                Token prefix:{" "}
                <code className="text-xs text-ink">{detail.tokenPrefix}</code>
              </p>
            </div>
            <div className="space-y-3 rounded-lg border border-line p-4">
              <p className="text-sm font-semibold">Token scopes</p>
              {scopeOptions.map((scope) => (
                <CheckboxField
                  key={scope.id}
                  label={scope.label}
                  checked={detail.scopes.includes(scope.id)}
                  onChange={(checked) =>
                    toggleScope(detail.id, scope.id, checked)
                  }
                />
              ))}
            </div>
            <p className="text-xs text-subtle">
              {mode === "http"
                ? "Scope changes are saved immediately. Clients can only read public delivery routes."
                : "Scope changes are saved to this workspace immediately. Clients can only read public delivery routes."}
            </p>
            <div className="flex gap-2">
              <Button
                variant="brand"
                size="app"
                disabled={
                  !can("api-management", "manage") ||
                  detail.status === "Revoked"
                }
                onClick={() => {
                  void rotateApiClient(detail.id)
                    .then((result) => {
                      if (!result.token) return;
                      setToken(result.token);
                      setDialog("API client token");
                    })
                    .catch(fail);
                }}
              >
                Rotate token
              </Button>
              <Button
                variant="danger"
                size="app"
                disabled={
                  !can("api-management", "delete") ||
                  detail.status === "Revoked"
                }
                onClick={() => setDialog("Revoke client")}
              >
                Revoke
              </Button>
            </div>
            <code className="block rounded-lg bg-canvas p-3 text-xs">
              GET /api/v1/public/articles?locale=en
            </code>
            <p className="text-xs text-subtle">
              Send the token as an Authorization: Bearer header on public API
              requests.
            </p>
          </div>
        </Modal>
      )}

      {dialog === "API client token" && (
        <Modal
          title="API client token"
          open
          onOpenChange={() => setDialog("")}
        >
          <div className="space-y-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              Copy this token now. It will not be shown again after you close
              this dialog. Only the token prefix is stored on the server.
            </div>
            <code className="block rounded-lg border border-line bg-canvas p-4 text-sm break-all">
              {token}
            </code>
            <Button
              variant="app"
              size="app"
              onClick={() => {
                navigator.clipboard
                  ?.writeText(token)
                  .then(() => notify("Token copied"))
                  .catch(() =>
                    notify("Clipboard unavailable; select and copy the token."),
                  );
              }}
            >
              <Icon name="copy" size={16} />
              Copy token
            </Button>
          </div>
        </Modal>
      )}

      {dialog === "Revoke client" && detail && (
        <ConfirmDialog
          title="Revoke client"
          open
          onOpenChange={() => setDialog("")}
          description="Confirm revoke client? The client is marked Revoked and its token stops working immediately."
          confirmLabel="Confirm"
          danger
          onSubmit={() => {
            const target = detail;
            void deleteApiClient(target.id)
              .then(() => {
                notify("API client revoked");
                setDialog("");
              })
              .catch(fail);
          }}
        />
      )}

      {dialog === "Create API client" && (
        <ConfirmDialog
          title="Create API client"
          open
          onOpenChange={() => setDialog("")}
          description="Create a read-only API client for an application. The bearer token is shown once after creation."
          confirmLabel="Save changes"
          fields={[
            {
              name: "name",
              label: "Client name",
              required: true,
              placeholder: "e.g. Marketing site",
            },
            {
              name: "description",
              label: "Description",
              type: "textarea",
              placeholder: "Add a short description...",
            },
          ]}
          onSubmit={(values) => {
            const expiresAt = new Date(
              Date.now() + 90 * 24 * 60 * 60 * 1000,
            ).toISOString();
            void createApiClient({
              name: values.name,
              description: values.description || undefined,
              scopes: ["content:read"],
              expiresAt,
            })
              .then((result) => {
                notify(`${values.name} created`);
                if (result.token) {
                  setToken(result.token);
                  setDialog("API client token");
                }
              })
              .catch(fail);
          }}
        />
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search API clients by name."
          confirmLabel="Apply filter"
          fields={[{ name: "query", label: "Search by name", defaultValue: search }]}
          onSubmit={(values) => setSearch(values.query)}
        />
      )}
    </>
  );
}
