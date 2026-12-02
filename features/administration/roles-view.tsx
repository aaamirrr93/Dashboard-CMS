"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Icon } from "@/components/shared/icon";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import type { WorkspaceRole } from "@/types/content";
import { cn } from "@/lib/utils";

const actions = ["Read", "Create", "Update", "Delete", "Publish", "Approve", "Manage"];
const modules = [
  "Content",
  "Content Types",
  "Components",
  "Media",
  "Pages",
  "Publishing",
  "Users",
  "Roles",
  "Menus",
  "API Management",
  "Webhooks",
  "Settings",
  "Activity Logs",
];

export function RolesView() {
  const { notify, config, setConfig } = useWorkspace();
  const roles = config.roles;
  const [role, setRole] = useState(
    () => config.roles.find((item) => item.id === "Editor")?.id ?? "",
  );
  const roleName = roles.find((item) => item.id === role)?.name ?? role;
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState("");

  function defaultChecked(moduleName: string, action: string) {
    const moduleIndex = modules.indexOf(moduleName);
    const actionIndex = actions.indexOf(action);
    return (
      roleName.includes("Admin") ||
      (moduleIndex < 6 &&
        actionIndex < (roleName === "Editor" ? 5 : 3))
    );
  }

  return (
    <>
      <PageHeader
        title="Roles & Permissions"
        eyebrow="Administration"
        description="Give every team member the right level of access."
      >
        <Button
          variant="brand"
          size="app"
          onClick={() => setDialog("Create role")}
        >
          <Icon name="plus" size={16} />
          Create role
        </Button>
        <Button
          variant="app"
          size="app"
          onClick={() =>
            notify(`${role} permission matrix saved for this session`)
          }
        >
          <Icon name="check" size={16} />
          Save permissions
        </Button>
      </PageHeader>

      <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
        Permission preview only. Production authorization must be enforced on
        the server, not just through navigation visibility.
      </div>

      <div className="grid gap-5 xl:grid-cols-[220px_1fr]">
        <div className="h-fit rounded-[10px] border border-line bg-surface p-3">
          {roles.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRole(item.id)}
              className={cn(
                "min-h-14 w-full rounded-md px-3 text-start text-sm",
                item.id === role
                  ? "bg-brand-soft font-medium text-brand"
                  : "text-ink",
              )}
            >
              {item.name}
              <span className="mt-1 block text-xs font-normal text-subtle">
                {item.description ?? ""}
              </span>
            </button>
          ))}
        </div>

        <Panel>
          <div className="border-b border-line p-5">
            <h2 className="font-semibold">{role}</h2>
            <p className="mt-1 text-sm text-subtle">
              Configure module-level access and actions.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas text-xs text-subtle">
                <tr>
                  <th className="p-4 text-start">Module</th>
                  {actions.map((action) => (
                    <th
                      key={action}
                      className="min-w-20 p-3 text-center font-medium"
                    >
                      {action}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modules.map((moduleName) => (
                  <tr className="border-t border-line" key={`${role}-${moduleName}`}>
                    <td className="p-4 font-medium whitespace-nowrap">
                      {moduleName}
                    </td>
                    {actions.map((action) => {
                      const key = `${role}-${moduleName}-${action}`;
                      return (
                        <td className="p-3 text-center" key={action}>
                          <input
                            type="checkbox"
                            aria-label={`${role} ${action} ${moduleName}`}
                            className="size-4 accent-violet-600"
                            checked={checked[key] ?? defaultChecked(moduleName, action)}
                            onChange={(event) =>
                              setChecked((current) => ({
                                ...current,
                                [key]: event.target.checked,
                              }))
                            }
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {dialog === "Create role" && (
        <ConfirmDialog
          title="Create role"
          open
          onOpenChange={() => setDialog("")}
          description="Define a new role for this workspace. Permissions can be configured immediately after creation."
          confirmLabel="Save changes"
          fields={[
            {
              name: "name",
              label: "Role name",
              required: true,
              placeholder: "e.g. Reviewer",
            },
            {
              name: "description",
              label: "Description",
              type: "textarea",
              placeholder: "Add a short description...",
            },
          ]}
          onSubmit={(values) => {
            const next: WorkspaceRole = {
              id: values.name,
              name: values.name,
              description: values.description || undefined,
            };
            void setConfig((current) => ({
              ...current,
              roles: [...current.roles, next],
            }));
            setRole(next.id);
            notify(`${values.name} created`);
          }}
        />
      )}
    </>
  );
}
