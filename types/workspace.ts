import type {
  PermissionAction,
  PermissionModule,
  RoleId,
} from "@/types/content";

/**
 * Presentation-facing aliases for the canonical content model.
 *
 * The shapes themselves live in `types/content.ts`, which is the single
 * source of truth for persisted data. This module keeps the import paths the
 * views already use.
 */
export type { Asset, Entry, FieldDef, RoleId, Schema } from "@/types/content";

/** Roles are configured per workspace (`WorkspaceConfig.roles`), so the
 * preview role is a role id rather than a closed union. */
export type Role = RoleId;

export type NavItem = {
  label: string;
  href: string;
  icon: string;
  description: string;
  /** The backend permission that unlocks this screen, if any. */
  permission?: {
    module: PermissionModule;
    action: PermissionAction;
  };
};

export type NavGroup = {
  name: string;
  items: NavItem[];
};
