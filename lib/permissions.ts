import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type PermissionAction,
  type PermissionModule,
  type RolePermissions,
  type WorkspaceRole,
} from "@/types/content";

/**
 * Permission helpers shared by the workspace seed, the snapshot migrations and
 * the administration screens. A role stores granted actions per module; no
 * screen or route should compare role names.
 */

export const PERMISSION_MODULE_LABELS: Record<PermissionModule, string> = {
  content: "Content",
  "content-types": "Content Types",
  components: "Components",
  media: "Media",
  pages: "Pages",
  publishing: "Publishing",
  users: "Users",
  roles: "Roles",
  menus: "Menus",
  "api-management": "API Management",
  webhooks: "Webhooks",
  settings: "Settings",
  "activity-logs": "Activity Logs",
};

export const PERMISSION_ACTION_LABELS: Record<PermissionAction, string> = {
  read: "Read",
  create: "Create",
  update: "Update",
  delete: "Delete",
  publish: "Publish",
  approve: "Approve",
  manage: "Manage",
};

export function emptyPermissions(): RolePermissions {
  return PERMISSION_MODULES.reduce<RolePermissions>((permissions, moduleName) => {
    permissions[moduleName] = [];
    return permissions;
  }, {} as RolePermissions);
}

export function allPermissions(): RolePermissions {
  return PERMISSION_MODULES.reduce<RolePermissions>((permissions, moduleName) => {
    permissions[moduleName] = [...PERMISSION_ACTIONS];
    return permissions;
  }, {} as RolePermissions);
}

type PermissionOverrides = Partial<Record<PermissionModule, PermissionAction[]>>;

/** Starts from no access and grants only the listed module actions. */
export function permissionsFor(
  overrides: PermissionOverrides,
): RolePermissions {
  return { ...emptyPermissions(), ...overrides };
}

export type PresetRoleId =
  | "super-admin"
  | "administrator"
  | "editor"
  | "author";

/** Built-in roles. Their ids are stable and referenced by `WorkspaceUser.roleId`. */
export const ROLE_PRESETS: Record<PresetRoleId, Omit<WorkspaceRole, "id">> = {
  "super-admin": {
    name: "Super Administrator",
    description: "Unrestricted workspace access",
    permissions: allPermissions(),
  },
  administrator: {
    name: "Administrator",
    description: "Full workspace access",
    permissions: allPermissions(),
  },
  editor: {
    name: "Editor",
    description: "Manage and publish content",
    permissions: permissionsFor({
      content: ["read", "create", "update", "delete", "publish"],
      "content-types": ["read"],
      components: ["read"],
      media: ["read", "create", "update", "delete"],
      pages: ["read", "create", "update", "delete", "publish"],
      publishing: ["read", "publish", "approve"],
      users: ["read"],
      menus: ["read", "create", "update", "delete"],
      "api-management": ["read"],
      webhooks: ["read"],
      settings: ["read"],
      "activity-logs": ["read"],
    }),
  },
  author: {
    name: "Author",
    description: "Create and edit own content",
    permissions: permissionsFor({
      content: ["read", "create", "update"],
      pages: ["read"],
      media: ["read", "create"],
      publishing: ["read"],
      "activity-logs": ["read"],
    }),
  },
};

export function isPresetRoleId(value: string): value is PresetRoleId {
  return Object.hasOwn(ROLE_PRESETS, value);
}

/** Matches a legacy role id/name to a preset; never a fuzzy partial match. */
export function presetForRole(
  value: string,
): Omit<WorkspaceRole, "id"> | undefined {
  const normalized = value.trim().toLowerCase();
  if (normalized === "super administrator" || normalized === "super admin") {
    return ROLE_PRESETS["super-admin"];
  }
  if (normalized === "administrator" || normalized === "admin") {
    return ROLE_PRESETS.administrator;
  }
  if (normalized === "editor") return ROLE_PRESETS.editor;
  if (normalized === "author") return ROLE_PRESETS.author;
  return undefined;
}

export function hasPermission(
  role: WorkspaceRole | undefined,
  moduleName: PermissionModule,
  action: PermissionAction,
): boolean {
  return role?.permissions[moduleName]?.includes(action) ?? false;
}

/**
 * Administration screens are gated by the ability to manage roles, not by a
 * role name: adding a custom administrator role grants the same access.
 */
export function isAdminRole(role: WorkspaceRole | undefined): boolean {
  return hasPermission(role, "roles", "manage");
}

export function normalizePermissions(raw: unknown): RolePermissions | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const permissions = emptyPermissions();
  for (const moduleName of PERMISSION_MODULES) {
    const actions = record[moduleName];
    if (!Array.isArray(actions)) continue;
    permissions[moduleName] = actions.filter(
      (action): action is PermissionAction =>
        typeof action === "string" &&
        (PERMISSION_ACTIONS as readonly string[]).includes(action),
    );
  }
  return permissions;
}

/** Stable, readable id for a role created in the Roles screen. */
export function roleIdFromName(name: string, taken: Iterable<string>): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "role";
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}
