"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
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
import { formatDate } from "@/lib/format";
import type { MenuDefinition, MenuItem } from "@/types/content";

/** Flattens nested menu items into the indented labels the editor renders. */
function flattenItems(items: MenuItem[], depth = 0): string[] {
  return items.flatMap((item) => [
    `${"  ".repeat(depth)}${item.label}`,
    ...flattenItems(item.children, depth + 1),
  ]);
}

/** Maps existing labels back to their items so ids and hrefs survive an edit. */
function itemsByLabel(items: MenuItem[]): Map<string, MenuItem> {
  const map = new Map<string, MenuItem>();
  const walk = (list: MenuItem[]) => {
    for (const item of list) {
      if (!map.has(item.label)) map.set(item.label, item);
      walk(item.children);
    }
  };
  walk(items);
  return map;
}

/**
 * Rebuilds the nested tree from the editor's indented labels (two spaces per
 * level), reusing the ids and hrefs of items that kept their label.
 */
function buildMenuItems(flat: string[], menu: MenuDefinition): MenuItem[] {
  const existing = itemsByLabel(menu.items);
  const roots: MenuItem[] = [];
  const stack: Array<{ depth: number; item: MenuItem }> = [];
  flat.forEach((line, index) => {
    const label = line.trim();
    if (!label) return;
    const depth = (line.length - line.trimStart().length) / 2;
    const previous = existing.get(label);
    if (previous) existing.delete(label);
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const item: MenuItem = previous
      ? { ...previous, children: [] }
      : { id: `${menu.id}-item-${index}`, label, href: `/${slug}`, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }
    if (stack.length > 0) stack[stack.length - 1].item.children.push(item);
    else roots.push(item);
    stack.push({ depth, item });
  });
  return roots;
}

export function MenusView() {
  const {
    notify,
    config,
    mode,
    can,
    createMenu,
    updateMenu,
    deleteMenu,
  } = useWorkspace();
  const menus = config.menus;
  const [items, setItems] = useState<string[]>(() =>
    flattenItems(config.menus[0]?.items ?? []),
  );
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detail, setDetail] = useState(
    () => config.menus[0]?.name ?? "",
  );
  const [selectedId, setSelectedId] = useState(0);

  const visible = menus.filter((menu) =>
    menu.name.toLowerCase().includes(search.toLowerCase()),
  );
  const currentMenu = menus.find((menu) => menu.name === detail);

  function openMenu(menu: MenuDefinition) {
    setDetail(menu.name);
    setItems(flattenItems(menu.items));
    setDialog("Menu editor");
  }

  return (
    <>
      <PageHeader
        title="Menus"
        eyebrow="Configuration"
        description="Manage structured navigation for your consuming applications."
      >
        <Button
          variant="brand"
          size="app"
          onClick={() => setDialog("Create menu")}
        >
          <Icon name="plus" size={16} />
          Create menu
        </Button>
      </PageHeader>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search menus..."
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
              {["Menu", "Locale", "Items", "Last updated", ""].map(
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
            {visible.map((menu) => (
              <TableRow key={menu.id} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-start"
                    onClick={() => openMenu(menu)}
                  >
                    <span className="rounded-lg bg-brand-soft p-2 text-brand">
                      <Icon name="list" size={19} />
                    </span>
                    <span className="font-medium">{menu.name}</span>
                  </button>
                </TableCell>
                <TableCell className="px-5 text-xs">{menu.locale}</TableCell>
                <TableCell className="px-5">
                  {menu.items.length} items
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {formatDate(menu.updatedAt)}
                </TableCell>
                <TableCell className="pe-4">
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    aria-label={`Manage ${menu.name}`}
                    onClick={() => openMenu(menu)}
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

      {dialog === "Menu editor" && (
        <Modal title="Menu editor" open wide onOpenChange={() => setDialog("")}>
          <div>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-semibold">{currentMenu?.name ?? detail}</h3>
              <Button
                variant="app"
                size="app"
                onClick={() => setItems((current) => [...current, "New item"])}
              >
                <Icon name="plus" size={16} />
                Add item
              </Button>
            </div>
            <p className="mb-5 text-sm text-subtle">
              Use the controls to reorder and nest links. Links are structured
              data for your frontend.
            </p>
            <div className="space-y-2">
              {items.map((item, index) => (
                <div
                  className={`flex items-center gap-2 rounded-lg border border-line p-2 ${item.startsWith("  ") ? "ms-8" : ""}`}
                  key={`${item}-${index}`}
                >
                  <Icon name="grip" size={16} />
                  <input
                    aria-label={`Menu item ${index + 1} label`}
                    className="min-h-9 flex-1 rounded-[7px] border-0 bg-surface px-3 py-2 text-sm text-ink"
                    value={item.trim()}
                    onChange={(event) =>
                      setItems((current) =>
                        current.map((value, position) =>
                          position === index
                            ? `${item.startsWith("  ") ? "  " : ""}${event.target.value}`
                            : value,
                        ),
                      )
                    }
                  />
                  <input
                    aria-label={`URL for ${item.trim()}`}
                    className="hidden min-h-9 w-40 rounded-[7px] border border-line bg-surface px-3 py-2 text-sm text-ink md:block"
                    defaultValue={`/${item.trim().toLowerCase().split(" ").join("-")}`}
                  />
                  <button
                    type="button"
                    aria-label={`Move ${item.trim()} up`}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    onClick={() => {
                      if (index === 0) return;
                      setItems((current) => {
                        const copy = [...current];
                        [copy[index], copy[index - 1]] = [
                          copy[index - 1],
                          copy[index],
                        ];
                        return copy;
                      });
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Nest ${item.trim()}`}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    onClick={() =>
                      setItems((current) =>
                        current.map((value, position) =>
                          position === index
                            ? value.startsWith("  ")
                              ? value.trim()
                              : `  ${value}`
                            : value,
                        ),
                      )
                    }
                  >
                    <Icon name="chevron" size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.trim()}`}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    onClick={() => {
                      setSelectedId(index);
                      setDialog("Remove menu item");
                    }}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between gap-2">
              <Button
                variant="danger"
                size="app"
                disabled={!can("menus", "delete")}
                onClick={() => setDialog("Delete menu")}
              >
                <Icon name="trash" size={16} />
                Delete menu
              </Button>
              <Button
                variant="brand"
                size="app"
                disabled={!can("menus", "update")}
                onClick={() => {
                  if (!currentMenu) return;
                  const target = currentMenu;
                  const nextItems = buildMenuItems(items, target);
                  void updateMenu(target.id, {
                    items: nextItems,
                    version: target.version,
                  })
                    .then(() => {
                      notify(`${target.name} saved`);
                      setDialog("");
                    })
                    .catch(() => {});
                }}
              >
                Save menu
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {dialog === "Delete menu" && currentMenu && (
        <ConfirmDialog
          title="Delete menu"
          open
          onOpenChange={() => setDialog("")}
          description={`Delete ${currentMenu.name}? This cannot be undone.`}
          confirmLabel="Delete menu"
          danger
          onSubmit={() => {
            const target = currentMenu;
            void deleteMenu(target.id)
              .then(() => {
                notify(`${target.name} deleted`);
                setDetail("");
                setItems([]);
              })
              .catch(() => {});
          }}
        />
      )}

      {dialog === "Remove menu item" && (
        <ConfirmDialog
          title="Remove menu item"
          open
          onOpenChange={() => setDialog("")}
          description={`Remove “${items[selectedId]?.trim()}” from this menu? Saving the menu applies the change.`}
          confirmLabel="Confirm"
          danger
          onSubmit={() => {
            setItems((current) =>
              current.filter((_, index) => index !== selectedId),
            );
            notify("Menu item removed");
          }}
        />
      )}

      {dialog === "Create menu" && (
        <ConfirmDialog
          title="Create menu"
          open
          onOpenChange={() => setDialog("")}
          description="Create a structured navigation menu for your frontend."
          confirmLabel="Save changes"
          fields={[
            {
              name: "name",
              label: "Menu name",
              required: true,
              placeholder: "e.g. Utility navigation",
            },
            {
              name: "description",
              label: "Description",
              type: "textarea",
              placeholder: "Add a short description...",
            },
          ]}
          onSubmit={(values) => {
            void createMenu({
              name: values.name,
              description: values.description || undefined,
              locale: config.settings.defaultLocale,
              items: [],
            })
              .then(() => notify(`${values.name} created`))
              .catch(() => {});
          }}
        />
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search menus by name."
          confirmLabel="Apply filter"
          fields={[{ name: "query", label: "Search by name", defaultValue: search }]}
          onSubmit={(values) => setSearch(values.query)}
        />
      )}
    </>
  );
}
