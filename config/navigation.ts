import type { WorkspaceRole } from "@/types/content";
import { isAdminRole } from "@/lib/permissions";
import type { NavGroup, NavItem } from "@/types/workspace";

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
      },
      {
        label: "Page Builder",
        href: "/page-builder",
        icon: "layout",
        description:
          "Compose structured pages with reusable components and Dynamic Zones.",
      },
      {
        label: "Media Library",
        href: "/media",
        icon: "image",
        description:
          "A home for every asset. Upload once, use it everywhere.",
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
        adminOnly: true,
      },
      {
        label: "Components",
        href: "/component-builder",
        icon: "components",
        description:
          "Build once. Reuse field groups across your content and page sections.",
        adminOnly: true,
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
      },
      {
        label: "Scheduled Publications",
        href: "/scheduled-publications",
        icon: "calendar",
        description:
          "The right content, at the right time. All times shown in UTC.",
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
      },
      {
        label: "Locales",
        href: "/locales",
        icon: "globe",
        description:
          "Create content for every audience, in their own language.",
      },
      {
        label: "Settings",
        href: "/settings",
        icon: "settings",
        description: "Make this workspace work for you.",
        adminOnly: true,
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
        adminOnly: true,
      },
      {
        label: "Roles & Permissions",
        href: "/roles",
        icon: "shield",
        description: "Give every team member the right level of access.",
        adminOnly: true,
      },
      {
        label: "API Management",
        href: "/api-management",
        icon: "code",
        description: "Securely connect your content to any application.",
        adminOnly: true,
      },
      {
        label: "Webhooks",
        href: "/webhooks",
        icon: "webhook",
        description: "Keep your applications in sync with content events.",
        adminOnly: true,
      },
      {
        label: "Activity Logs",
        href: "/activity-logs",
        icon: "activity",
        description: "A clear trail of changes across your workspace.",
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

export function canAccess(
  role: WorkspaceRole | undefined,
  item: NavItem,
): boolean {
  return !item.adminOnly || isAdminRole(role);
}

export function visibleNav(role: WorkspaceRole | undefined): NavGroup[] {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccess(role, item)),
    }))
    .filter((group) => group.items.length > 0);
}
