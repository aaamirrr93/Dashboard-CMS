"use client";

import { EmptyState } from "@/components/shared/empty-state";
import { Icon } from "@/components/shared/icon";
import { Panel } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import type { Schema } from "@/types/content";
import { cn } from "@/lib/utils";

export function ModelingListView({
  componentMode,
  savedRemotely = false,
  list,
  filtered,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  entryCount,
  onSelect,
}: {
  componentMode: boolean;
  savedRemotely?: boolean;
  list: Schema[];
  filtered: Schema[];
  filter: string;
  onFilterChange: (filter: string) => void;
  search: string;
  onSearchChange: (search: string) => void;
  entryCount: (schema: Schema) => number;
  onSelect: (schema: Schema) => void;
}) {
  return (
    <>
      <div className="mb-6 flex items-center gap-3 rounded-lg border border-violet-200 bg-brand-soft px-4 py-3 text-sm text-brand dark:border-violet-500/30">
        <Icon name="layers" size={19} />
        <p>
          {componentMode
            ? "Components are reusable field groups, not standalone entries. Embed them in a content type or Dynamic Zone."
            : "Your schema is the source of truth. Every content type automatically generates an editor and an API structure."}
        </p>
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
          <div className="flex gap-1" role="tablist">
            {(componentMode
              ? ["All components", "Sections", "Shared"]
              : ["All types", "Collection Type", "Single Type"]
            ).map((label) => {
              const active =
                filter === label ||
                (componentMode &&
                  filter === "All types" &&
                  label === "All components");
              return (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={cn(
                    "min-h-10 rounded-md px-3 text-sm",
                    active
                      ? "bg-brand-soft font-medium text-brand"
                      : "text-subtle",
                  )}
                  onClick={() => onFilterChange(label)}
                >
                  {label}
                  {label.startsWith("All") && (
                    <span className="ms-2 rounded bg-surface px-1.5 text-xs">
                      {list.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="w-full sm:w-64">
            <SearchField
              value={search}
              onChange={onSearchChange}
              placeholder={`Search ${componentMode ? "components" : "content types"}...`}
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-line bg-canvas hover:bg-canvas">
              {[
                "Name",
                "API identifier",
                componentMode ? "Category" : "Type",
                "Fields",
                componentMode ? "Used in" : "Entries",
                "Updated",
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
            {filtered.map((item) => (
              <TableRow key={item.api} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-start"
                    onClick={() => onSelect(item)}
                  >
                    <span className="rounded-lg border border-violet-100 bg-brand-soft p-2.5 text-brand dark:border-violet-500/20">
                      <Icon name={item.icon} size={20} />
                    </span>
                    <span className="font-semibold">
                      {item.name}
                      <span className="mt-1 block text-xs font-normal text-subtle">
                        {item.description}
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5 py-5">
                  <code className="rounded bg-canvas px-2 py-1 text-xs text-subtle">
                    {item.api}
                  </code>
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {componentMode ? item.api.split(".")[0] : item.kind}
                </TableCell>
                <TableCell className="px-5">{item.fields.length}</TableCell>
                <TableCell className="px-5">
                  {componentMode ? `${item.fields.length} types` : entryCount(item)}
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {formatDate(item.updatedAt)}
                </TableCell>
                <TableCell className="pe-3">
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => onSelect(item)}
                  >
                    <Icon name="chevron" size={17} />
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {filtered.length === 0 && <EmptyState title="No matching definitions" />}

        <div className="border-t border-line px-5 py-4 text-xs text-subtle">
          {list.length} {componentMode ? "reusable components" : "content types"} ·
          Definitions saved {savedRemotely ? "to the backend" : "in this browser"}
        </div>
      </Panel>
    </>
  );
}
