"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Icon } from "@/components/shared/icon";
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
import type { Locale, LocaleDirection } from "@/types/content";

function localeLabel(locales: Locale[], code: string) {
  const match = locales.find((item) => item.code === code);
  return match ? `${match.label} (${match.code})` : code;
}

export function LocalesView() {
  const { notify, config, setConfig, can } = useWorkspace();
  const canUpdate = can("settings", "update");
  const locales = config.locales;
  const defaultLocale = config.settings.defaultLocale;
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detailCode, setDetailCode] = useState(
    () => config.locales[0]?.code ?? "",
  );
  const detail =
    locales.find((item) => item.code === detailCode) ?? locales[0];

  const visible = locales.filter((locale) =>
    locale.label.toLowerCase().includes(search.toLowerCase()),
  );
  const fallbackOptions = [
    "None",
    ...locales
      .filter((locale) => locale.code !== detail?.code)
      .map((locale) => `${locale.label} (${locale.code})`),
  ];

  return (
    <>
      <PageHeader
        title="Locales"
        eyebrow="Configuration"
        description="Create content for every audience, in their own language."
      >
        <Button
          variant="brand"
          size="app"
          disabled={!canUpdate}
          onClick={() => setDialog("Add locale")}
        >
          <Icon name="plus" size={16} />
          Add locale
        </Button>
      </PageHeader>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search locales..."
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
              {["Language", "Code", "Direction", "Fallback", "Status", ""].map(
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
            {visible.map((locale) => (
              <TableRow key={locale.code} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    disabled={!canUpdate}
                    className="flex items-center gap-3 text-start disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => {
                      setDetailCode(locale.code);
                      setDialog("Edit locale");
                    }}
                  >
                    <span className="rounded-lg bg-brand-soft p-2 text-brand">
                      <Icon name="globe" size={19} />
                    </span>
                    <span className="font-medium">{locale.label}</span>
                  </button>
                </TableCell>
                <TableCell className="px-5">
                  <code className="text-xs">{locale.code}</code>
                  {locale.code === defaultLocale && (
                    <span className="ms-3 rounded bg-brand-soft px-2 py-1 text-xs text-brand">
                      Default
                    </span>
                  )}
                </TableCell>
                <TableCell className="px-5 text-xs">
                  {locale.direction.toUpperCase()}
                </TableCell>
                <TableCell className="px-5 text-xs">
                  {locale.fallback ? localeLabel(locales, locale.fallback) : "—"}
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge status={locale.enabled ? "Active" : "Inactive"} />
                </TableCell>
                <TableCell className="pe-4">
                  <button
                    type="button"
                    disabled={!canUpdate}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={`Manage ${locale.label}`}
                    onClick={() => {
                      setDetailCode(locale.code);
                      setDialog("Edit locale");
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

      {(dialog === "Add locale" || dialog === "Edit locale") && (
        <ConfirmDialog
          title={dialog}
          open
          onOpenChange={() => setDialog("")}
          description={
            dialog === "Edit locale"
              ? "Update this locale for the workspace. Content in the locale stays available for every entry."
              : "Add a language for your content. Locale codes must follow the language-REGION format."
          }
          confirmLabel="Save changes"
          fields={[
            {
              name: "name",
              label: dialog === "Edit locale" ? "Display name" : "Language",
              required: true,
              defaultValue: dialog === "Edit locale" ? (detail?.label ?? "") : "",
              placeholder: "e.g. French",
            },
            {
              name: "code",
              label: "Locale code",
              required: true,
              defaultValue:
                dialog === "Edit locale" ? (detail?.code ?? "") : "",
              placeholder: "e.g. fr-FR",
            },
            {
              name: "direction",
              label: "Text direction",
              type: "select",
              options: ["LTR", "RTL"],
              defaultValue: detail?.direction === "rtl" ? "RTL" : "LTR",
            },
            {
              name: "fallback",
              label: "Fallback locale",
              type: "select",
              options: fallbackOptions,
              defaultValue:
                detail?.fallback && dialog === "Edit locale"
                  ? localeLabel(locales, detail.fallback)
                  : "None",
            },
            {
              name: "enabled",
              label: "Status",
              type: "select",
              options: ["Active", "Inactive"],
              defaultValue:
                detail && dialog === "Edit locale" && !detail.enabled
                  ? "Inactive"
                  : "Active",
            },
          ]}
          onSubmit={(values) => {
            const direction: LocaleDirection =
              values.direction === "RTL" ? "rtl" : "ltr";
            const fallback =
              values.fallback === "None"
                ? null
                : (locales.find(
                    (item) => `${item.label} (${item.code})` === values.fallback,
                  )?.code ?? null);
            const next: Locale = {
              code: values.code,
              label: values.name,
              direction,
              fallback,
              enabled: values.enabled !== "Inactive",
            };
            if (dialog === "Add locale") {
              void setConfig((current) => ({
                ...current,
                locales: [...current.locales, next],
              }));
              setDetailCode(next.code);
              notify(`${values.name} created`);
            } else {
              void setConfig((current) => ({
                ...current,
                locales: current.locales.map((item) =>
                  item.code === detailCode ? next : item,
                ),
              }));
              setDetailCode(next.code);
              notify(`${values.name} updated`);
            }
          }}
        >
          {detail && (
            <div
              dir={detail.direction}
              className="rounded-lg bg-canvas p-4 text-sm"
            >
              <p className="font-semibold">
                {detail.label} content preview
              </p>
              <p className="mt-2 text-subtle">
                Text shown in {detail.direction.toUpperCase()} direction.
              </p>
            </div>
          )}
        </ConfirmDialog>
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search locales by display name."
          confirmLabel="Apply filter"
          fields={[{ name: "query", label: "Search by name", defaultValue: search }]}
          onSubmit={(values) => setSearch(values.query)}
        />
      )}
    </>
  );
}
