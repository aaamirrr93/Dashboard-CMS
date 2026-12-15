"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { PageHeader, Panel, PanelHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { Entry } from "@/types/content";
import { cn } from "@/lib/utils";

const quickActions = [
  {
    title: "Create content",
    subtitle: "Start with a content type",
    icon: "file",
    href: "/content",
    permission: { module: "content", action: "create" } as const,
  },
  {
    title: "Upload media",
    subtitle: "Add images, videos, and files",
    icon: "upload",
    href: "/media",
    permission: { module: "media", action: "create" } as const,
  },
  {
    title: "Create content type",
    subtitle: "Define your content structure",
    icon: "box",
    href: "/content-types",
    permission: { module: "content-types", action: "create" } as const,
  },
  {
    title: "Create a page",
    subtitle: "Build with reusable blocks",
    icon: "layout",
    href: "/page-builder",
    permission: { module: "pages", action: "create" } as const,
  },
];

export function DashboardView() {
  const router = useRouter();
  const { entries, schemas, can, config, sessionUser } = useWorkspace();
  const [period, setPeriod] = useState("Last 7 days");
  const [tab, setTab] = useState("All content");
  const now = useNow();
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
  const schemaName = (schemaId: string) =>
    schemas.find((schema) => schema.id === schemaId)?.name ?? schemaId;
  const scheduleForEntry = (entry: Entry) => {
    const schema = schemas.find((item) => item.id === entry.type);
    const dateField = schema?.fields.find(
      (field) => field.type === "DateTime" || field.type === "Date",
    );
    const value = dateField ? entry.data[dateField.key] : undefined;
    const iso =
      typeof value === "string" && value ? value : entry.updatedAt;
    const date = new Date(iso);
    return {
      month: date
        .toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })
        .toUpperCase(),
      day: date.toLocaleDateString("en-US", {
        day: "numeric",
        timeZone: "UTC",
      }),
      time: date.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "UTC",
      }),
    };
  };

  const published = entries.filter((entry) => entry.status === "Published");
  const draft = entries.filter((entry) => entry.status === "Draft");
  const review = entries.filter((entry) => entry.status === "In Review");
  const scheduled = entries.filter((entry) => entry.status === "Scheduled");
  const visible = tab === "All content" ? entries : entries.filter((entry) => entry.status === tab);

  const stats = [
    {
      title: "Total content entries",
      value: entries.length,
      icon: "file",
      color: "text-violet-600 bg-violet-50 dark:bg-violet-500/15 dark:text-violet-300",
      note: `Across ${schemas.length} content types`,
      trend: "+2 this week",
      href: "",
    },
    {
      title: "Published",
      value: published.length,
      icon: "checkcircle",
      color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300",
      note: "Live and available via API",
      trend: `${Math.round((published.length / (entries.length || 1)) * 100)}% of all content`,
      href: "",
    },
    {
      title: "Drafts",
      value: draft.length,
      icon: "edit",
      color: "text-slate-600 bg-slate-100 dark:bg-slate-500/20 dark:text-slate-300",
      note: "Work in progress",
      trend: "Continue editing",
      href: "/content",
    },
    {
      title: "Awaiting review",
      value: review.length,
      icon: "clock",
      color: "text-amber-600 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300",
      note: "Ready for your attention",
      trend: "View review queue",
      href: "/review-queue",
    },
  ];

  const maxEntries = Math.max(
    ...schemas.map(
      (schema) => entries.filter((entry) => entry.type === schema.id).length,
    ),
    1,
  );

  return (
    <>
      <PageHeader
        title={`Welcome back, ${sessionUser?.name?.split(" ")[0] || "Alex"}`}
        description="Here’s what’s happening with your content today."
      >
        <div className="flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-subtle">
          <Icon name="calendar" size={16} />
          <span>
            {now
              ? new Date(now).toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })
              : "Today"}
          </span>
        </div>
        <Link
          href="/content"
          className={buttonVariants({ variant: "brand", size: "app" })}
        >
          <Icon name="plus" size={16} />
          Create content
        </Link>
      </PageHeader>

      <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <div
            key={stat.title}
            className="rounded-[10px] border border-line bg-surface px-5 pt-5 pb-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-subtle">
                {stat.title}
              </span>
              <span className={cn("rounded-lg p-2", stat.color)}>
                <Icon name={stat.icon} size={17} />
              </span>
            </div>
            <div className="mt-3 text-[33px] leading-none font-semibold tracking-tight">
              {stat.value.toLocaleString()}
            </div>
            <p className="mt-2 text-xs text-subtle">{stat.note}</p>
            <div className="mt-4 border-t border-line pt-3">
              {stat.href ? (
                <button
                  type="button"
                  onClick={() => router.push(stat.href)}
                  className="flex min-h-6 items-center gap-2 text-xs font-medium text-brand"
                >
                  {stat.trend}
                  <Icon name="arrow" size={13} />
                </button>
              ) : (
                <span
                  className={cn(
                    "text-xs",
                    index === 0
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-subtle",
                  )}
                >
                  {index === 0 && <span className="me-1">↗</span>}
                  {stat.trend}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      <section className="mb-7">
        <h2 className="mb-3 text-sm font-semibold">Quick actions</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {quickActions
            .filter((action) =>
              can(action.permission.module, action.permission.action),
            )
            .map((action) => (
              <button
                key={action.title}
                type="button"
                onClick={() => router.push(action.href)}
                className="group flex min-h-[80px] items-center gap-3 rounded-[10px] border border-line bg-surface px-4 py-3 text-start transition hover:border-violet-300 hover:shadow-sm"
              >
                <span className="rounded-lg bg-brand-soft p-2.5 text-brand">
                  <Icon name={action.icon} size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {action.title}
                  </span>
                  <span className="mt-1 hidden text-xs text-subtle md:block">
                    {action.subtitle}
                  </span>
                </span>
                <Icon
                  name="arrow"
                  size={15}
                  className="hidden text-subtle 2xl:block"
                />
              </button>
            ))}
        </div>
      </section>

      <div className="mb-6 grid min-w-0 gap-6 xl:grid-cols-[1fr_330px]">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
            <div>
              <h2 className="text-base font-semibold">Content overview</h2>
              <p className="mt-1 text-xs text-subtle">Your content at a glance</p>
            </div>
            <select
              aria-label="Overview period"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="min-h-9 rounded-md border border-line bg-surface px-3 text-xs"
            >
              <option>Last 7 days</option>
              <option>Last 30 days</option>
            </select>
          </div>
          <div className="grid gap-5 p-5 md:grid-cols-[1fr_180px]">
            <div className="min-w-0">
              <div className="mb-4 flex items-baseline gap-2">
                <span className="text-3xl font-semibold">{entries.length}</span>
                <span className="text-xs text-subtle">
                  entries in your workspace
                </span>
              </div>
              <div className="flex h-[95px] items-end gap-2.5 pt-2">
                {schemas.map((schema) => {
                  const all = entries.filter(
                    (entry) => entry.type === schema.id,
                  );
                  const live = all.filter(
                    (entry) => entry.status === "Published",
                  ).length;
                  return (
                    <div
                      key={schema.id}
                      className="relative flex h-full flex-1 items-end justify-center rounded-t-md bg-canvas"
                    >
                      <div
                        title={`${schema.name}: ${all.length} entries`}
                        className="flex w-full max-w-14 flex-col justify-end overflow-hidden rounded-t-md bg-violet-200"
                        style={{
                          height: `${Math.max((all.length / maxEntries) * 100, 4)}%`,
                        }}
                      >
                        <div
                          className="w-full bg-[#8d72df]"
                          style={{
                            height: `${(live / (all.length || 1)) * 100}%`,
                            minHeight: live ? 8 : 0,
                          }}
                        />
                      </div>
                      <span className="sr-only">
                        {schema.name}: {all.length} entries
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-around gap-1">
                {schemas.map((schema) => (
                  <span
                    key={schema.id}
                    className="max-w-16 truncate text-xs text-subtle"
                  >
                    {schema.name === "Global settings"
                      ? "Settings"
                      : schema.name}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col justify-center gap-3 md:border-s md:border-line md:ps-5">
              {[
                ["Published", published.length, "bg-[#8d72df]"],
                ["Draft", draft.length, "bg-violet-200"],
                ["In review", review.length, "bg-amber-300"],
                ["Scheduled", scheduled.length, "bg-slate-300"],
              ].map(([label, count, color]) => (
                <div className="flex items-center gap-2 text-xs" key={label}>
                  <span className={cn("size-2 rounded-sm", color)} />
                  <span className="flex-1 text-subtle">{label}</span>
                  <span className="font-semibold">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <Panel className="flex flex-col">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="text-base font-semibold">Upcoming publications</h2>
            <span className="rounded bg-elevated px-1.5 py-0.5 text-xs">
              {scheduled.length}
            </span>
          </div>
          <div className="flex-1 px-5 py-5">
            {scheduled.map((entry) => {
              const when = scheduleForEntry(entry);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => router.push("/scheduled-publications")}
                  className="flex w-full gap-3 text-start"
                >
                  <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg border border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300">
                    <span className="text-xs font-semibold">{when.month}</span>
                    <span className="text-lg leading-5 font-semibold">
                      {when.day}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-medium">
                      {entry.title}
                    </span>
                    <span className="mt-1 block text-xs text-subtle">
                      {schemaName(entry.type)} · {when.time} UTC
                    </span>
                    <span className="mt-2 inline-block text-xs text-brand">
                      Scheduled to publish
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => router.push("/scheduled-publications")}
            className="mx-5 flex min-h-12 items-center justify-between border-t border-line text-xs font-medium text-brand"
          >
            View schedule
            <Icon name="arrow" size={14} />
          </button>
        </Panel>
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1fr_330px]">
        <Panel>
          <PanelHeader title="Recently edited content" className="p-5">
            <button
              type="button"
              onClick={() => router.push("/content")}
              className="flex min-h-8 items-center gap-1 text-xs font-medium text-brand"
            >
              View all content
              <Icon name="arrow" size={14} />
            </button>
          </PanelHeader>
          <div
            className="flex gap-5 border-b border-line px-5"
            role="tablist"
          >
            {["All content", "Published", "Draft"].map((label) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={label === tab}
                onClick={() => setTab(label)}
                className={cn(
                  "min-h-10 border-b-2 px-1 text-xs font-medium",
                  label === tab
                    ? "border-violet-600 text-brand"
                    : "border-transparent text-subtle",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm whitespace-nowrap">
              <thead className="bg-canvas text-xs text-subtle">
                <tr>
                  {["Title", "Status", "Last edited", ""].map((heading, index) => (
                    <th
                      key={index}
                      className="px-5 py-3 text-start font-medium"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.slice(0, 5).map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-t border-line hover:bg-elevated"
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => router.push("/content")}
                        className="flex items-center gap-3 text-start"
                      >
                        <span className="rounded-md border border-line p-2 text-subtle">
                          <Icon
                            name={
                              schemas.find((schema) => schema.id === entry.type)
                                ?.icon || "file"
                            }
                            size={16}
                          />
                        </span>
                        <span className="text-sm font-medium">
                          {entry.title}
                          <span className="mt-0.5 block text-xs font-normal text-subtle">
                            {schemaName(entry.type)}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={entry.status} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={userName(entry.authorId)} small />
                        <span className="text-xs text-subtle">
                          {formatRelativeTime(entry.updatedAt, now)}
                        </span>
                      </div>
                    </td>
                    <td className="pe-4">
                      <button
                        type="button"
                        onClick={() => router.push("/content")}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Edit ${entry.title}`}
                      >
                        <Icon name="more" size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between p-5">
            <h2 className="text-base font-semibold">Recent activity</h2>
            <Icon name="activity" size={16} className="text-subtle" />
          </div>
          <div className="space-y-5 px-5 pb-5">
            {entries.slice(0, 4).map((entry, index) => (
              <div key={entry.id} className="relative flex gap-3">
                {index < 3 && (
                  <span className="absolute start-[15px] top-9 h-[calc(100%-12px)] w-px bg-line" />
                )}
                <Avatar name={userName(entry.authorId)} />
                <div className="min-w-0 text-xs leading-5">
                  <span className="font-semibold">
                    {userName(entry.authorId)}
                  </span>
                  <span className="text-subtle">
                    {" "}
                    {entry.status === "Published"
                      ? "published"
                      : entry.status === "In Review"
                        ? "submitted for review"
                        : "updated"}
                  </span>
                  <button
                    type="button"
                    onClick={() => router.push("/content")}
                    className="block text-start font-medium"
                  >
                    {entry.title}
                  </button>
                  <span className="text-subtle">
                    {formatRelativeTime(entry.updatedAt, now)}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => router.push("/activity-logs")}
            className="mx-5 flex min-h-12 w-[calc(100%-40px)] items-center justify-between border-t border-line text-xs font-medium text-brand"
          >
            View all activity
            <Icon name="arrow" size={14} />
          </button>
        </Panel>
      </div>

      <Panel className="mt-6 flex flex-wrap items-center gap-5 px-5 py-4">
        <span className="rounded-lg bg-brand-soft p-2.5 text-brand">
          <Icon name="code" size={21} />
        </span>
        <div className="flex-1">
          <h3 className="text-sm font-semibold">
            Structured once. Delivered everywhere.
          </h3>
          <p className="mt-1 text-xs text-subtle">
            Your published content is designed for any website, app, or digital
            experience.
          </p>
        </div>
        <Button
          variant="app"
          size="app"
          onClick={() => router.push("/api-management")}
        >
          <Icon name="code" size={16} />
          Explore your API <span className="ms-1 text-subtle">↗</span>
        </Button>
      </Panel>
    </>
  );
}
