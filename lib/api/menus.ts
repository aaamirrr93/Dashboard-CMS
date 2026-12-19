import type { MenuDefinition, MenuItem } from "@/types/content";
import { apiRequest } from "./client";

type MenuItemDto = {
  id?: string;
  label?: string;
  href?: string;
  entryId?: string | null;
  children?: MenuItemDto[];
};

type MenuDto = {
  id: string;
  uid: string;
  name: string;
  description?: string | null;
  locale: string;
  items?: MenuItemDto[];
  updatedAt?: string;
  version?: number;
};

export type MenuItemInput = {
  id?: string;
  label: string;
  href: string;
  entryId?: string | null;
  children?: MenuItemInput[];
};

export type CreateMenuInput = {
  uid?: string;
  name: string;
  description?: string;
  locale: string;
  items: MenuItemInput[];
};

export type UpdateMenuInput = {
  name?: string;
  description?: string;
  locale?: string;
  items?: MenuItemInput[];
  version?: number;
};

function toItems(items: MenuItemDto[]): MenuItem[] {
  return (items ?? []).map((item) => {
    const mapped: MenuItem = {
      id: item.id ?? "",
      label: item.label ?? "",
      href: item.href ?? "",
      children: toItems(item.children ?? []),
    };
    if (item.entryId) mapped.entryId = item.entryId;
    return mapped;
  });
}

function fromItems(items: MenuItemInput[]): MenuItemInput[] {
  return items.map((item) => {
    const payload: MenuItemInput = {
      id: item.id,
      label: item.label,
      href: item.href,
      children: fromItems(item.children ?? []),
    };
    if (item.entryId) payload.entryId = item.entryId;
    return payload;
  });
}

function toMenu(dto: MenuDto): MenuDefinition {
  const menu: MenuDefinition = {
    id: dto.uid,
    uid: dto.uid,
    name: dto.name,
    locale: dto.locale,
    items: toItems(dto.items ?? []),
  };
  if (dto.description) menu.description = dto.description;
  if (dto.updatedAt) menu.updatedAt = dto.updatedAt;
  if (typeof dto.version === "number") menu.version = dto.version;
  return menu;
}

/** GET /admin/menus */
export async function listMenus(locale?: string): Promise<MenuDefinition[]> {
  const query = locale ? `?locale=${encodeURIComponent(locale)}` : "";
  const data = await apiRequest<MenuDto[]>(`/admin/menus${query}`);
  return (data ?? []).map(toMenu);
}

/** POST /admin/menus */
export async function createMenu(input: CreateMenuInput): Promise<MenuDefinition> {
  const body: Record<string, unknown> = {
    name: input.name,
    locale: input.locale,
    items: fromItems(input.items),
  };
  if (input.uid) body.uid = input.uid;
  if (input.description) body.description = input.description;
  const data = await apiRequest<MenuDto>("/admin/menus", {
    method: "POST",
    body,
  });
  return toMenu(data);
}

/** PUT /admin/menus/{uid}; present fields replace, `items` replaces the tree. */
export async function updateMenu(
  uid: string,
  input: UpdateMenuInput,
): Promise<MenuDefinition> {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.description !== undefined) body.description = input.description;
  if (input.locale !== undefined) body.locale = input.locale;
  if (input.items !== undefined) body.items = fromItems(input.items);
  if (input.version !== undefined) body.version = input.version;
  const data = await apiRequest<MenuDto>(
    `/admin/menus/${encodeURIComponent(uid)}`,
    { method: "PUT", body },
  );
  return toMenu(data);
}

/** DELETE /admin/menus/{uid} */
export async function deleteMenu(uid: string): Promise<void> {
  await apiRequest<void>(`/admin/menus/${encodeURIComponent(uid)}`, {
    method: "DELETE",
  });
}
