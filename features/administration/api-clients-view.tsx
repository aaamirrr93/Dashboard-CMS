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

const scopes = [
  "Read published content",
  "Read media",
  "Read menus",
  "Preview draft content",
];

export function ApiClientsView() {
  const { notify } = useWorkspace();
  const [clients, setClients] = useState([
    "Production website",
    "Mobile application",
    "Development preview",
  ]);
  const [inactive, setInactive] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detail, setDetail] = useState("");
  const [token, setToken] = useState("");

  const visible = clients.filter((name) =>
    name.toLowerCase().includes(search.toLowerCase()),
  );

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
            {visible.map((name, index) => (
              <TableRow key={name} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-start"
                    onClick={() => {
                      setDetail(name);
                      setDialog("API client details");
                    }}
                  >
                    <span className="rounded-lg bg-brand-soft p-2 text-brand">
                      <Icon name="code" size={19} />
                    </span>
                    <span className="font-medium">
                      {name}
                      <span className="mt-1 block text-xs font-normal text-subtle">
                        Read-only content delivery
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5">
                  <span className="rounded bg-elevated px-2 py-1 text-xs">
                    content:read
                  </span>
                  <span className="ms-1 text-xs text-subtle">+2</span>
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge
                    status={inactive.includes(name) ? "Inactive" : "Active"}
                  />
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {index === 0 ? "2 minutes ago" : "Yesterday"}
                </TableCell>
                <TableCell className="pe-4">
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    aria-label={`Manage ${name}`}
                    onClick={() => {
                      setDetail(name);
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
          {visible.length} records · Local prototype
        </div>
      </Panel>

      {dialog === "API client details" && (
        <Modal title="API client details" open onOpenChange={() => setDialog("")}>
          <div className="space-y-5">
            <h3 className="text-xl font-semibold">{detail}</h3>
            <StatusBadge status="Active" />
            <div className="space-y-2 text-sm text-subtle">
              <p>Created October 14, 2025</p>
              <p>Expires January 14, 2026</p>
              <p>Last used 2 minutes ago</p>
            </div>
            <div className="space-y-3 rounded-lg border border-line p-4">
              <p className="text-sm font-semibold">Token scopes</p>
              {scopes.map((scope, index) => (
                <CheckboxField key={scope} label={scope} checked={index < 3} />
              ))}
            </div>
            <p className="text-xs text-subtle">
              No write scopes are enabled by default.
            </p>
            <div className="flex gap-2">
              <Button
                variant="brand"
                size="app"
                onClick={() => {
                  setToken(
                    `forma_demo_${crypto.randomUUID().split("-").join("")}`,
                  );
                  setDialog("Demo token generated");
                }}
              >
                Generate demo token
              </Button>
              <Button
                variant="danger"
                size="app"
                onClick={() => setDialog("Revoke client")}
              >
                Revoke
              </Button>
            </div>
            <code className="block rounded-lg bg-canvas p-3 text-xs">
              GET /api/content/v1/articles?locale=en
            </code>
            <p className="text-xs text-subtle">
              Illustrative endpoint only; no API is connected.
            </p>
          </div>
        </Modal>
      )}

      {dialog === "Demo token generated" && (
        <Modal
          title="Demo token generated"
          open
          onOpenChange={() => setDialog("")}
        >
          <div className="space-y-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              Copy this demonstration value now. It will not be shown again after
              you close this dialog. It is not a real API credential.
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
                  .then(() => notify("Demo token copied"))
                  .catch(() =>
                    notify("Clipboard unavailable; select and copy the token."),
                  );
              }}
            >
              <Icon name="copy" size={16} />
              Copy demo token
            </Button>
          </div>
        </Modal>
      )}

      {dialog === "Revoke client" && (
        <ConfirmDialog
          title="Revoke client"
          open
          onOpenChange={() => setDialog("")}
          description="Confirm revoke client? This changes the local preview state only. No real credentials exist."
          confirmLabel="Confirm"
          danger
          onSubmit={() => {
            setInactive((current) => [...current, detail]);
            notify("Status updated locally");
          }}
        />
      )}

      {dialog === "Create API client" && (
        <ConfirmDialog
          title="Create API client"
          open
          onOpenChange={() => setDialog("")}
          description="Create a read-only API client for an application. Tokens are never sent by this prototype."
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
            setClients((current) => [...current, values.name]);
            notify(`${values.name} created for this session`);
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
