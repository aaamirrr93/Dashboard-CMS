"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormField, SelectField, TextField } from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import type { Locale, WorkspaceSettings } from "@/types/content";
import {
  buildFormDefaults,
  buildFormSchema,
  type FieldSpec,
} from "@/schemas/forms";
import { cn } from "@/lib/utils";

const tabs = [
  "General",
  "Localization",
  "Media and Uploads",
  "API Defaults",
  "Preview Configuration",
  "System Information",
];

const timezones = [
  "UTC — Coordinated Universal Time",
  "America / New York",
  "Asia / Tehran",
];

/** Builds each settings tab's fields from the workspace's current values. */
function tabFields(
  settings: WorkspaceSettings,
  locales: Locale[],
): Record<string, FieldSpec[]> {
  const defaultLocale = locales.find(
    (locale) => locale.code === settings.defaultLocale,
  );
  return {
    General: [
      {
        name: "workspaceName",
        label: "Workspace name",
        required: true,
        defaultValue: settings.workspaceName,
      },
      {
        name: "cmsName",
        label: "CMS name",
        required: true,
        defaultValue: settings.cmsName,
      },
      {
        name: "timezone",
        label: "Default timezone",
        type: "select",
        options: timezones,
        defaultValue:
          timezones.find((option) => option.startsWith(settings.timezone)) ??
          timezones[0],
      },
      {
        name: "adminEmail",
        label: "Administrator email",
        type: "email",
        required: true,
        defaultValue: settings.adminEmail,
      },
    ],
    Localization: [
      {
        name: "defaultLocale",
        label: "Default locale",
        defaultValue: defaultLocale
          ? `${defaultLocale.label} (${defaultLocale.code})`
          : settings.defaultLocale,
        required: true,
      },
      { name: "fallback", label: "Fallback configuration", defaultValue: "Default" },
    ],
    "Media and Uploads": [
      {
        name: "maxUpload",
        label: "Maximum upload size (MB)",
        defaultValue: String(settings.maxUploadMb),
        required: true,
      },
      { name: "fallback", label: "Fallback configuration", defaultValue: "Default" },
    ],
    "API Defaults": [
      {
        name: "pageSize",
        label: "Default page size",
        defaultValue: String(settings.pageSize),
        required: true,
      },
      {
        name: "maxPageSize",
        label: "Maximum page size",
        defaultValue: String(settings.maxPageSize),
        required: true,
      },
    ],
    "Preview Configuration": [
      {
        name: "previewUrl",
        label: "Preview URL template",
        defaultValue: settings.previewUrlTemplate,
        required: true,
      },
      { name: "fallback", label: "Fallback configuration", defaultValue: "Default" },
    ],
  };
}

function SettingsForm({
  tab,
  settings,
  locales,
  readOnly,
  onSave,
}: {
  tab: string;
  settings: WorkspaceSettings;
  locales: Locale[];
  readOnly: boolean;
  onSave: (values: Record<string, string>) => void;
}) {
  const fields = tabFields(settings, locales)[tab] ?? [];
  const schema = buildFormSchema(fields);
  const form = useForm<Record<string, string>>({
    resolver: zodResolver(schema),
    defaultValues: buildFormDefaults(fields),
  });

  // The workspace loads after the first render; show the loaded backend values.
  useEffect(() => {
    form.reset(buildFormDefaults(fields));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, settings, locales]);

  return (
    <form
      className="max-w-xl space-y-6"
      onSubmit={form.handleSubmit(onSave)}
    >
      {fields.map((field) => (
        <FormField
          key={field.name}
          label={field.label}
          htmlFor={`settings-${field.name}`}
          required={field.required}
          help={field.help}
          error={form.formState.errors[field.name]?.message}
        >
          {field.type === "select" ? (
            <SelectField
              id={`settings-${field.name}`}
              disabled={readOnly}
              {...form.register(field.name)}
            >
              {(field.options ?? []).map((option) => (
                <option key={option}>{option}</option>
              ))}
            </SelectField>
          ) : (
            <TextField
              id={`settings-${field.name}`}
              type={field.type ?? "text"}
              disabled={readOnly}
              {...form.register(field.name)}
            />
          )}
        </FormField>
      ))}
      <Button type="submit" variant="brand" size="app" disabled={readOnly}>
        Save changes
      </Button>
    </form>
  );
}

/** Maps a settings tab's form values onto the workspace settings it edits. */
function settingsPatch(
  tab: string,
  values: Record<string, string>,
  settings: WorkspaceSettings,
  locales: Locale[],
): Partial<WorkspaceSettings> {
  const positive = (raw: string, fallback: number) => {
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
  switch (tab) {
    case "General":
      return {
        workspaceName: values.workspaceName,
        cmsName: values.cmsName,
        timezone: values.timezone.split(" \u2014 ")[0].trim(),
        adminEmail: values.adminEmail,
      };
    case "Localization": {
      const match = locales.find(
        (locale) => `${locale.label} (${locale.code})` === values.defaultLocale,
      );
      return { defaultLocale: match?.code ?? values.defaultLocale };
    }
    case "Media and Uploads":
      return { maxUploadMb: positive(values.maxUpload, settings.maxUploadMb) };
    case "API Defaults":
      return {
        pageSize: positive(values.pageSize, settings.pageSize),
        maxPageSize: positive(values.maxPageSize, settings.maxPageSize),
      };
    case "Preview Configuration":
      return { previewUrlTemplate: values.previewUrl };
    default:
      return {};
  }
}

export function SettingsView() {
  const { notify, config, setConfig, can } = useWorkspace();
  const [tab, setTab] = useState("General");
  const canUpdate = can("settings", "update");

  function save(tabName: string, values: Record<string, string>) {
    if (!canUpdate) return;
    const patch = settingsPatch(
      tabName,
      values,
      config.settings,
      config.locales,
    );
    void setConfig((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
    notify(`${tabName} settings saved`);
  }

  return (
    <>
      <PageHeader
        title="Settings"
        eyebrow="Configuration"
        description="Make this workspace work for you."
      />

      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <aside className="h-fit rounded-[10px] border border-line bg-surface p-3">
          {tabs.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setTab(name)}
              className={cn(
                "min-h-12 w-full rounded-md px-3 text-start text-sm",
                tab === name
                  ? "bg-brand-soft font-medium text-brand"
                  : "text-subtle",
              )}
            >
              {name}
            </button>
          ))}
        </aside>

        <div className="max-w-4xl rounded-[10px] border border-line bg-surface p-6">
          <h2 className="mb-1 text-lg font-semibold">{tab}</h2>
          <p className="mb-7 text-sm text-subtle">
            Workspace preferences and configuration.
          </p>

          {tab === "System Information" ? (
            <div className="space-y-4 text-sm">
              {[
                ["CMS version", "Forma 1.0.0"],
                ["Environment", "Local prototype"],
                ["Database", "Not connected"],
                ["Storage", "Browser session"],
                ["Background worker", "Not configured"],
              ].map(([key, value]) => (
                <div
                  className="flex justify-between border-b border-line pb-3"
                  key={key}
                >
                  <span className="text-subtle">{key}</span>
                  <span>{value}</span>
                </div>
              ))}
            </div>
          ) : (
            <SettingsForm
              key={tab}
              tab={tab}
              settings={config.settings}
              locales={config.locales}
              readOnly={!canUpdate}
              onSave={(values) => save(tab, values)}
            />
          )}

          <div className="mt-6 rounded-lg border border-line bg-canvas p-4 text-sm text-subtle">
            <div className="mb-2 flex items-center gap-2 font-medium text-ink">
              <Icon name="shield" size={17} />
              Secrets stay outside settings
            </div>
            Provider credentials are managed through environment configuration
            and are never exposed here.
          </div>
        </div>
      </div>
    </>
  );
}
