import type { NavGroup, NavItem } from "@/types/workspace";
import type {
  PermissionAction,
  PermissionModule,
} from "@/types/content";

/** Permission predicate: true when the current user holds the grant. */
export type Can = (
  moduleName: PermissionModule,
  action: PermissionAction,
) => boolean;

export const navigation: NavGroup[] = [
  {
    name: "",
    items: [
      {
        label: "Dashboard",
        href: "/",
        icon: "dashboard",
        description: "Here’s what’s happening with your content today.",
      },
    ],
  },
  {
    name: "Content",
    items: [
      {
        label: "Content Manager",
        href: "/content",
        icon: "file",
        description:
          "Your content, organized. Create, edit, and publish in one place.",
        permission: { module: "content", action: "read" },
      },
      {
        label: "Page Builder",
        href: "/page-builder",
        icon: "layout",
        description:
          "Compose structured pages with reusable components and Dynamic Zones.",
        permission: { module: "pages", action: "read" },
      },
      {
        label: "Media Library",
        href: "/media",
        icon: "image",
        description:
          "A home for every asset. Upload once, use it everywhere.",
        permission: { module: "media", action: "read" },
      },
    ],
  },
  {
    name: "Content modeling",
    items: [
      {
        label: "Content Types",
        href: "/content-types",
        icon: "box",
        description:
          "Define the structure of your content. We’ll take care of the forms.",
        permission: { module: "content-types", action: "read" },
      },
      {
        label: "Components",
        href: "/component-builder",
        icon: "components",
        description:
          "Build once. Reuse field groups across your content and page sections.",
        permission: { module: "components", action: "read" },
      },
    ],
  },
  {
    name: "Publishing",
    items: [
      {
        label: "Review Queue",
        href: "/review-queue",
        icon: "checkcircle",
        description: "Give great content the final review it deserves.",
        permission: { module: "publishing", action: "read" },
      },
      {
        label: "Scheduled Publications",
        href: "/scheduled-publications",
        icon: "calendar",
        description:
          "The right content, at the right time. All times shown in UTC.",
        permission: { module: "publishing", action: "read" },
      },
    ],
  },
  {
    name: "Configuration",
    items: [
      {
        label: "Menus",
        href: "/menus",
        icon: "list",
        description:
          "Manage structured navigation for your consuming applications.",
        permission: { module: "menus", action: "read" },
      },
      {
        label: "Locales",
        href: "/locales",
        icon: "globe",
        description:
          "Create content for every audience, in their own language.",
        permission: { module: "settings", action: "read" },
      },
      {
        label: "Settings",
        href: "/settings",
        icon: "settings",
        description: "Make this workspace work for you.",
        permission: { module: "settings", action: "read" },
      },
    ],
  },
  {
    name: "Administration",
    items: [
      {
        label: "Users",
        href: "/users",
        icon: "users",
        description: "Manage the people who bring your content to life.",
        permission: { module: "users", action: "read" },
      },
      {
        label: "Roles & Permissions",
        href: "/roles",
        icon: "shield",
        description: "Give every team member the right level of access.",
        permission: { module: "roles", action: "read" },
      },
      {
        label: "API Management",
        href: "/api-management",
        icon: "code",
        description: "Securely connect your content to any application.",
        permission: { module: "api-management", action: "read" },
      },
      {
        label: "Webhooks",
        href: "/webhooks",
        icon: "webhook",
        description: "Keep your applications in sync with content events.",
        permission: { module: "webhooks", action: "read" },
      },
      {
        label: "Activity Logs",
        href: "/activity-logs",
        icon: "activity",
        description: "A clear trail of changes across your workspace.",
        permission: { module: "activity-logs", action: "read" },
      },
    ],
  },
];

export const navItems: NavItem[] = navigation.flatMap((group) => group.items);

export function findNavItem(pathname: string): NavItem | undefined {
  return navItems.find((item) => item.href === pathname);
}

export function navGroupFor(pathname: string): string {
  return (
    navigation.find((group) => group.items.some((i) => i.href === pathname))
      ?.name || "Workspace"
  );
}

export function canAccess(can: Can, item: NavItem): boolean {
  if (!item.permission) return true;
  return can(item.permission.module, item.permission.action);
}

export function visibleNav(can: Can): NavGroup[] {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccess(can, item)),
    }))
    .filter((group) => group.items.length > 0);
}

/** The permission a screen requires, used by the workspace route guard. */
export function requiredPermissionFor(
  pathname: string,
): NavItem["permission"] | undefined {
  return findNavItem(pathname)?.permission;
}
