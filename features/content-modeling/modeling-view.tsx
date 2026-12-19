"use client";

import { useState } from "react";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ModelingListView } from "@/features/content-modeling/modeling-list";
import { ModelingSchemaPanel } from "@/features/content-modeling/modeling-schema-panel";
import {
  CreateModelForm,
  FieldConfigForm,
  FieldPickerForm,
  SchemaPublishForm,
} from "@/features/content-modeling/modeling-dialogs";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { ApiError } from "@/lib/api/client";
import { defaultTitleField } from "@/lib/content/title";
import { componentSchemas } from "@/lib/seed-data";
import type { FieldDef, FieldType, Schema } from "@/types/content";

const EMPTY_FIELD: FieldDef = { key: "", name: "", type: "Text" };

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return `${error.code}: ${error.report}`;
  return error instanceof Error && error.message
    ? error.message
    : "The schema could not be saved.";
}

/** The backend needs a `titleField` that names one of the schema's fields. */
function withTitleField(schema: Schema): Schema {
  if (
    schema.titleField &&
    schema.fields.some((field) => field.key === schema.titleField)
  ) {
    return schema;
  }
  return { ...schema, titleField: defaultTitleField(schema.fields) };
}

export function ModelingView({ componentMode }: { componentMode: boolean }) {
  const { mode, schemas, setSchemas, createSchema, saveSchema, entries, notify, can } =
    useWorkspace();
  const remote = mode === "http";
  const [error, setError] = useState("");
  const [localComponents, setLocalComponents] = useState<Schema[]>(componentSchemas);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All types");
  const [tab, setTab] = useState("Fields");
  const [dialog, setDialog] = useState("");
  const [field, setField] = useState<FieldDef>(EMPTY_FIELD);
  const [fieldIndex, setFieldIndex] = useState(-1);
  const [dirty, setDirty] = useState(false);
  const [changes, setChanges] = useState({ fields: false, metadata: false });
  const [savedTitleField, setSavedTitleField] = useState("");

  const contentTypes = remote
    ? schemas.filter((item) => item.kind !== "Component")
    : schemas;
  const components = remote
    ? schemas.filter((item) => item.kind === "Component")
    : localComponents;
  const list = componentMode ? components : contentTypes;
  const setList = componentMode
    ? remote
      ? setSchemas
      : setLocalComponents
    : setSchemas;
  const permissionModule = componentMode ? "components" : "content-types";
  const canCreate = can(permissionModule, "create");
  const canUpdate = can(permissionModule, "update");
  const schema = list.find((item) => item.api === selected);
  const count = (target: Schema) =>
    entries.filter((entry) => entry.type === target.id).length;

  /**
   * Persists a schema edit and stamps `updatedAt`. `fields` marks a change to
   * the field collection (add/edit/remove/reorder); only field-set changes
   * bump `version`, and only once the change is saved or published.
   */
  function update(next: Schema, change: "fields" | "metadata" = "metadata") {
    if (!canUpdate) return;
    setList((current) =>
      current.map((item) =>
        item.api === selected
          ? {
              ...withTitleField(next),
              updatedAt: new Date().toISOString(),
            }
          : item,
      ),
    );
    setDirty(true);
    setChanges((current) => ({ ...current, [change]: true }));
  }

  function resetChanges() {
    setDirty(false);
    setChanges({ fields: false, metadata: false });
  }

  function selectSchema(next: Schema) {
    setSelected(next.api);
    setTab("Fields");
    setSavedTitleField(next.titleField ?? "");
    resetChanges();
  }

  function move(from: number, to: number) {
    if (!schema || to < 0 || to >= schema.fields.length || from === to) return;
    const fields = [...schema.fields];
    const [moved] = fields.splice(from, 1);
    fields.splice(to, 0, moved);
    update({ ...schema, fields }, "fields");
  }

  function openField(target: FieldDef, index: number) {
    setField(target);
    setFieldIndex(index);
    setDialog("Configure field");
  }

  function pickFieldType(type: FieldType) {
    setField(
      type === "Relation"
        ? { key: "", name: "", type, cardinality: "one" }
        : { key: "", name: "", type },
    );
    setFieldIndex(-1);
    setDialog("Configure field");
  }

  function saveField(nextField: FieldDef) {
    if (!schema || !canUpdate) return;
    const currentField = fieldIndex >= 0 ? schema.fields[fieldIndex] : undefined;
    if (
      currentField &&
      JSON.stringify(currentField) === JSON.stringify(nextField)
    ) {
      setDialog("");
      return;
    }
    const fields = [...schema.fields];
    if (fieldIndex >= 0) fields[fieldIndex] = nextField;
    else fields.push(nextField);
    update({ ...schema, fields }, "fields");
    setDialog("");
    notify("Field configuration saved");
  }

  async function publishSchema() {
    if (!schema || !canUpdate) return;
    const published: Schema = {
      ...schema,
      version: changes.fields ? schema.version + 1 : schema.version,
      updatedAt: new Date().toISOString(),
    };
    if (componentMode && !remote) {
      setList((current) =>
        current.map((item) => (item.api === selected ? published : item)),
      );
      resetChanges();
      setDialog("");
      notify("Component saved in this local prototype");
      return;
    }
    try {
      // `PUT /fields` does not change titleField, so a titleField change needs
      // the full update endpoint.
      const fieldsOnly =
        changes.fields &&
        !changes.metadata &&
        (published.titleField ?? "") === savedTitleField;
      const saved = await saveSchema(published, fieldsOnly);
      setList((current) =>
        current.map((item) => (item.api === selected ? saved : item)),
      );
      setSavedTitleField(saved.titleField ?? "");
      setError("");
      resetChanges();
      setDialog("");
      notify("Schema saved");
    } catch (caught) {
      setError(messageFor(caught));
      setDialog("");
    }
  }

  function removeField() {
    if (!schema || !canUpdate) return;
    update(
      {
        ...schema,
        version: schema.version + 1,
        fields: schema.fields.filter((_, index) => index !== fieldIndex),
      },
      "fields",
    );
    resetChanges();
    setDialog("");
    notify("Field removed from active definition");
  }

  const filtered = list.filter(
    (item) =>
      item.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter.startsWith("All") ||
        (componentMode
          ? item.api.startsWith(filter.toLowerCase())
          : item.kind === filter)),
  );

  return (
    <>
      <PageHeader
        title={
          schema ? schema.name : componentMode ? "Components" : "Content types"
        }
        eyebrow={
          schema
            ? `${componentMode ? "Components" : "Content Types"} / ${schema.name}`
            : "Content modeling"
        }
        description={
          schema
            ? `API identifier: ${schema.api} · ${schema.kind} · Schema v${schema.version}`
            : componentMode
              ? "Build once. Reuse field groups across your content and page sections."
              : "Define the structure of your content. We’ll take care of the forms."
        }
      >
        {schema ? (
          <>
            <Button
              variant="app"
              size="app"
              onClick={() => {
                setSelected("");
                resetChanges();
              }}
            >
              Back to list
            </Button>
            <Button variant="app" size="app" onClick={() => setTab("Preview")}>
              <Icon name="eye" size={16} />
              Preview form
            </Button>
            <Button
              variant="brand"
              size="app"
              disabled={!canUpdate}
              onClick={() => setDialog("Publish schema")}
            >
              <Icon name="check" size={16} />
              {dirty ? "Publish changes" : "Publish schema"}
            </Button>
          </>
        ) : (
          <Button
            variant="brand"
            size="app"
            disabled={!canCreate}
            onClick={() => setDialog("Create")}
          >
            <Icon name="plus" size={16} />
            Create {componentMode ? "component" : "content type"}
          </Button>
        )}
      </PageHeader>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {schema ? (
        <ModelingSchemaPanel
          schema={schema}
          tab={tab}
          onTabChange={setTab}
          dirty={dirty}
          readOnly={!canUpdate}
          entryCount={count(schema)}
          onAddField={() => setDialog("Add field")}
          onOpenField={openField}
          onMove={move}
          onUpdate={update}
          notify={notify}
          remote={remote}
        />
      ) : (
                  <ModelingListView
          componentMode={componentMode}
          savedRemotely={remote}
          list={list}
          filtered={filtered}
          filter={filter}
          onFilterChange={setFilter}
          search={search}
          onSearchChange={setSearch}
          entryCount={count}
          onSelect={selectSchema}
        />
      )}

      <Modal
        title={
          dialog === "Create"
            ? `Create ${componentMode ? "component" : "content type"}`
            : dialog
        }
        open={dialog !== ""}
        wide={dialog === "Add field"}
        onOpenChange={() => setDialog("")}
      >
        {dialog === "Create" && (
          <CreateModelForm
            componentMode={componentMode}
            list={list}
            onCreate={(next) => {
              if (!canCreate) return;
              if (componentMode && !remote) {
                setList((current) => [...current, next]);
                setSelected(next.api);
                setTab("Fields");
                setDialog("");
                notify("Definition created. Add your first field.");
                return;
              }
              void (async () => {
                try {
                  const saved = await createSchema(next);
                  setSelected(saved.api);
                  setSavedTitleField(saved.titleField ?? "");
                  setTab("Fields");
                  setDialog("");
                  setError("");
                  notify("Definition created. Add your first field.");
                } catch (caught) {
                  setError(messageFor(caught));
                }
              })();
            }}
          />
        )}

        {dialog === "Add field" && <FieldPickerForm onPick={pickFieldType} />}

        {dialog === "Configure field" && schema && (
          <FieldConfigForm
            initialField={field}
            fieldIndex={fieldIndex}
            schema={schema}
            schemas={contentTypes}
            components={components}
            onSave={saveField}
            onRequestRemove={() => setDialog("Remove field")}
          />
        )}

        {(dialog === "Publish schema" || dialog === "Remove field") && (
          <SchemaPublishForm
            mode={dialog === "Remove field" ? "remove" : "publish"}
            entryCount={schema ? count(schema) : 0}
            onCancel={() => setDialog("")}
                            onConfirm={
                  dialog === "Remove field"
                    ? removeField
                    : () => void publishSchema()
                }
          />
        )}
      </Modal>
    </>
  );
}
