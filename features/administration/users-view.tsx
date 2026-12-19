"use client";

import { useState } from "react";
import { Avatar } from "@/components/shared/avatar";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField, SelectField } from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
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
import { formatDate, formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";

export function UsersView() {
  const { notify, config, mode, can, createUser, updateUser } = useWorkspace();
  const users = config.users;
  const roleNames = config.roles.map((role) => role.name);
  const roleName = (roleId: string) =>
    config.roles.find((role) => role.id === roleId)?.name ?? roleId;
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState("");
  const [detailId, setDetailId] = useState("");
  const [assignedRole, setAssignedRole] = useState(
    () => config.roles[0]?.id ?? "",
  );
  const now = useNow();

  const visible = users.filter((user) =>
    user.name.toLowerCase().includes(search.toLowerCase()),
  );
  const detail = users.find((user) => user.id === detailId);

  return (
    <>
      <PageHeader
        title="Users"
        eyebrow="Administration"
        description="Manage the people who bring your content to life."
      >
        <Button
          variant="brand"
          size="app"
          disabled={!can("users", "create")}
          onClick={() => setDialog("Invite user")}
        >
          <Icon name="plus" size={16} />
          Invite user
        </Button>
      </PageHeader>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="w-full md:w-80">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search users..."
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
              {["Name", "Role", "Status", "Last login", ""].map(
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
            {visible.map((user) => (
              <TableRow key={user.id} className="border-line hover:bg-elevated">
                <TableCell className="px-5 py-5">
                  <button
                    type="button"
                    className="flex items-center gap-3 text-start"
                    onClick={() => {
                      setDetailId(user.id);
                      setAssignedRole(user.roleId);
                      setDialog("User details");
                    }}
                  >
                    <Avatar name={user.name} />
                    <span className="font-medium">
                      {user.name}
                      <span className="mt-1 block text-xs font-normal text-subtle">
                        {user.email}
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="px-5 text-xs">
                  {roleName(user.roleId)}
                </TableCell>
                <TableCell className="px-5">
                  <StatusBadge status={user.active ? "Active" : "Inactive"} />
                </TableCell>
                <TableCell className="px-5 text-xs text-subtle">
                  {formatRelativeTime(user.lastLoginAt, now)}
                </TableCell>
                <TableCell className="pe-4">
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    aria-label={`Manage ${user.name}`}
                    onClick={() => {
                      setDetailId(user.id);
                      setAssignedRole(user.roleId);
                      setDialog("User details");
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
          {visible.length} records{mode === "http" ? "" : " · Local prototype"}
        </div>
      </Panel>

      {dialog === "User details" && detail && (
        <Modal title="User details" open onOpenChange={() => setDialog("")}>
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={detail.name} />
              <div>
                <h3 className="font-semibold">{detail.name}</h3>
                <p className="mt-1 text-sm text-subtle">{detail.email}</p>
              </div>
            </div>
            <StatusBadge status={detail.active ? "Active" : "Inactive"} />
            <p className="text-sm text-subtle">
              Created {formatDate(detail.createdAt)} · Last active{" "}
              {detail.lastLoginAt
                ? formatRelativeTime(detail.lastLoginAt, now).toLowerCase()
                : "never"}
            </p>
            <FormField label="Assigned role" htmlFor="user-role">
              <SelectField
                id="user-role"
                value={assignedRole}
                onChange={(event) => setAssignedRole(event.target.value)}
              >
                {config.roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </SelectField>
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="app"
                size="app"
                disabled={!can("users", "update")}
                onClick={() => {
                  void updateUser(detailId, { roleId: assignedRole })
                    .then(() => {
                      notify("Role assignment updated");
                      setDialog("");
                    })
                    .catch(() => {});
                }}
              >
                Save role
              </Button>
              <Button
                variant="danger"
                size="app"
                disabled={!can("users", "manage")}
                onClick={() =>
                  setDialog(
                    detail.active ? "Deactivate user" : "Activate user",
                  )
                }
              >
                {detail.active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {(dialog === "Deactivate user" || dialog === "Activate user") && (
        <ConfirmDialog
          title={dialog}
          open
          onOpenChange={() => setDialog("")}
          description={`Confirm ${dialog.toLowerCase()}? This changes the user's status for this workspace.`}
          confirmLabel="Confirm"
          danger={dialog === "Deactivate user"}
          onSubmit={() => {
            const nextActive = !detail?.active;
            if (!detail) return;
            void updateUser(detail.id, { active: nextActive })
              .then(() => notify("User status updated"))
              .catch(() => {});
          }}
        />
      )}

      {dialog === "Invite user" && (
        <ConfirmDialog
          title="Invite user"
          open
          onOpenChange={() => setDialog("")}
          description={
            mode === "http"
              ? "Create an account on this workspace. No invitation email is sent. The password must meet the security policy."
              : "Prototype only. No invitation email is sent; the password is validated but not stored."
          }
          confirmLabel="Save changes"
          fields={[
            {
              name: "name",
              label: "Full name",
              required: true,
              placeholder: "e.g. Sam Taylor",
            },
            {
              name: "email",
              label: "Email address",
              type: "email",
              required: true,
              placeholder: "name@example.com",
            },
            {
              name: "password",
              label: "Password",
              type: "password",
              required: true,
              minLength: 12,
              help: "At least 12 characters.",
              placeholder: "At least 12 characters",
            },
            {
              name: "role",
              label: "Role",
              type: "select",
              options: roleNames,
            },
          ]}
          onSubmit={(values) => {
            const name = values.name;
            void createUser({
              name,
              email: values.email,
              password: values.password,
              roleId:
                config.roles.find((role) => role.name === values.role)?.id ??
                config.roles[0]?.id ??
                "author",
            })
              .then(() => notify(`${name} invited`))
              .catch(() => {});
          }}
        />
      )}

      {dialog === "Filter records" && (
        <ConfirmDialog
          title="Filter records"
          open
          onOpenChange={() => setDialog("")}
          description="Search users by name."
          confirmLabel="Apply filter"
          fields={[{ name: "query", label: "Search by name", defaultValue: search }]}
          onSubmit={(values) => setSearch(values.query)}
        />
      )}
    </>
  );
}
