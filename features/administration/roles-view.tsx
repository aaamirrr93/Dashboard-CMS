"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Icon } from "@/components/shared/icon";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import {
  PERMISSION_ACTION_LABELS,
  PERMISSION_MODULE_LABELS,
  emptyPermissions,
  hasPermission,
  roleIdFromName,
} from "@/lib/permissions";
import { authErrorMessage } from "@/lib/auth-store";
import { createRole, deleteRole, updateRole } from "@/lib/api/roles";
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type PermissionAction,
  type PermissionModule,
  type RolePermissions,
  type WorkspaceRole,
} from "@/types/content";
import { cn } from "@/lib/utils";

export function RolesView() {
  const { notify, config, setConfig, mode, can, refreshRoles } = useWorkspace();
  const roles = config.roles;
  const http = mode === "http";
  const [selectedRoleId, setSelectedRoleId] = useState(
    () => roles.find((item) => item.id === "editor")?.id ?? roles[0]?.id ?? "",
  );
  const role = roles.find((item) => item.id === selectedRoleId) ?? roles[0];
  const [draft, setDraft] = useState<{
    roleId: string;
    permissions: RolePermissions;
  } | null>(null);
  const permissions =
    draft?.roleId === role?.id ? draft.permissions : role?.permissions;
  const [dialog, setDialog] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Only the super-admin role is fixed: the backend lets roles:update change the
  // other built-in roles, but never lets super-admin lose roles:manage.
  const readOnly = role?.id === "super-admin";
  const systemRole = role?.system === true;
  const canUpdate = can("roles", "update");
  const canCreate = can("roles", "create");
  const canDelete = can("roles", "delete");
  const candidateRoles =
    role && permissions
      ? roles.map((item) =>
          item.id === role.id ? { ...item, permissions } : item,
        )
      : roles;
  const wouldLockOut =
    !http &&
    !!role &&
    !!permissions &&
    !readOnly &&
    !candidateRoles.some((item) => hasPermission(item, "roles", "manage"));

  function toggle(moduleName: PermissionModule, action: PermissionAction) {
    if (!role || readOnly || !canUpdate) return;
    const current = permissions ?? emptyPermissions();
    const granted = current[moduleName] ?? [];
    setDraft({
      roleId: role.id,
      permissions: {
        ...current,
        [moduleName]: granted.includes(action)
          ? granted.filter((item) => item !== action)
          : [...granted, action],
      },
    });
  }

  async function savePermissions() {
    if (!role || !permissions || readOnly || !canUpdate) return;
    if (wouldLockOut) {
      setError(
        "Save blocked: at least one role must keep Manage on Roles, otherwise nobody could administer the workspace.",
      );
      return;
    }
    setError("");
    if (http) {
      setBusy(true);
      try {
        await updateRole(role.id, {
          name: role.name,
          description: role.description,
          permissions,
        });
        await refreshRoles();
        setDraft(null);
        notify(`${role.name} permissions saved`);
      } catch (saveError) {
        setError(authErrorMessage(saveError));
      } finally {
        setBusy(false);
      }
      return;
    }
    void setConfig((current) => ({
      ...current,
      roles: current.roles.map((item) =>
        item.id === role.id ? { ...item, permissions } : item,
      ),
    }));
    setDraft(null);
    notify(`${role.name} permissions saved`);
  }

  function createNewRole(values: { name: string; description: string }) {
    setError("");
    if (http) {
      void (async () => {
        try {
          const created = await createRole({
            name: values.name,
            description: values.description || undefined,
            permissions: emptyPermissions(),
          });
          await refreshRoles();
          setSelectedRoleId(created.id);
          setDraft(null);
          notify(`${values.name} created`);
        } catch (createError) {
          setError(authErrorMessage(createError));
        }
      })();
      return;
    }
    const next: WorkspaceRole = {
      id: roleIdFromName(values.name, roles.map((item) => item.id)),
      name: values.name,
      description: values.description || undefined,
      permissions: emptyPermissions(),
    };
    void setConfig((current) => ({
      ...current,
      roles: [...current.roles, next],
    }));
    setSelectedRoleId(next.id);
    setDraft(null);
    notify(`${values.name} created`);
  }

  function removeRole() {
    if (!role) return;
    setError("");
    if (http) {
      void (async () => {
        try {
          await deleteRole(role.id);
          await refreshRoles();
          setSelectedRoleId("");
          notify(`${role.name} deleted`);
        } catch (deleteError) {
          setError(authErrorMessage(deleteError));
        }
      })();
      return;
    }
    void setConfig((current) => ({
      ...current,
      roles: current.roles.filter((item) => item.id !== role.id),
    }));
    setSelectedRoleId("");
    notify(`${role.name} deleted`);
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
          disabled={!canCreate}
          onClick={() => setDialog("Create role")}
        >
          <Icon name="plus" size={16} />
          Create role
        </Button>
        <Button
          variant="danger"
          size="app"
          disabled={readOnly || systemRole || !canDelete}
          onClick={() => setDialog("Delete role")}
        >
          <Icon name="trash" size={16} />
          Delete role
        </Button>
        <Button
          variant="app"
          size="app"
          disabled={readOnly || !canUpdate || busy}
          onClick={() => void savePermissions()}
        >
          <Icon name="check" size={16} />
          Save permissions
        </Button>
      </PageHeader>

      {!http && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          Permission preview only. Production authorization must be enforced on
          the server, not just through navigation visibility.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {readOnly && (
        <div className="mb-5 rounded-lg border border-line bg-elevated p-4 text-sm">
          <strong>Built-in role.</strong> Super Administrator always keeps full
          access, so its permissions are read-only.
        </div>
      )}

      {systemRole && !readOnly && (
        <div className="mb-5 rounded-lg border border-line bg-elevated p-4 text-sm">
          <strong>Built-in role.</strong> Its permissions can be changed, but it
          cannot be deleted.
        </div>
      )}

      {wouldLockOut && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
        >
          Save blocked: at least one role must keep <strong>Manage</strong> on
          Roles, otherwise nobody could administer the workspace.
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[220px_1fr]">
        <div className="h-fit rounded-[10px] border border-line bg-surface p-3">
          {roles.length === 0 && (
            <p className="p-3 text-sm text-subtle">
              {http ? "Loading roles from the server…" : "No roles yet."}
            </p>
          )}
          {roles.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedRoleId(item.id);
                setDraft(null);
                setError("");
              }}
              className={cn(
                "min-h-14 w-full rounded-md px-3 text-start text-sm",
                item.id === role?.id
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
            <h2 className="font-semibold">{role?.name ?? "Role"}</h2>
            <p className="mt-1 text-sm text-subtle">
              Configure module-level access and actions. Role id:{" "}
              <code className="text-xs">{role?.id ?? "—"}</code>
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas text-xs text-subtle">
                <tr>
                  <th className="p-4 text-start">Module</th>
                  {PERMISSION_ACTIONS.map((action) => (
                    <th
                      key={action}
                      className="min-w-20 p-3 text-center font-medium"
                    >
                      {PERMISSION_ACTION_LABELS[action]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERMISSION_MODULES.map((moduleName) => (
                  <tr
                    className="border-t border-line"
                    key={`${role?.id ?? "role"}-${moduleName}`}
                  >
                    <td className="p-4 font-medium whitespace-nowrap">
                      {PERMISSION_MODULE_LABELS[moduleName]}
                    </td>
                    {PERMISSION_ACTIONS.map((action) => (
                      <td className="p-3 text-center" key={action}>
                        <input
                          type="checkbox"
                          aria-label={`${role?.name ?? "Role"} ${PERMISSION_ACTION_LABELS[action]} ${PERMISSION_MODULE_LABELS[moduleName]}`}
                          className="size-4 accent-violet-600"
                          disabled={readOnly || !canUpdate}
                          checked={
                            permissions?.[moduleName]?.includes(action) ?? false
                          }
                          onChange={() => toggle(moduleName, action)}
                        />
                      </td>
                    ))}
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
          onSubmit={(values) =>
            createNewRole({
              name: values.name ?? "",
              description: values.description ?? "",
            })
          }
        />
      )}

      {dialog === "Delete role" && role && (
        <ConfirmDialog
          title="Delete role"
          open
          onOpenChange={() => setDialog("")}
          description={`Delete ${role.name}? This cannot be undone.`}
          confirmLabel="Delete role"
          danger
          onSubmit={removeRole}
        />
      )}
    </>
  );
}
