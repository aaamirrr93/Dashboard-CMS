import { describe, expect, it } from "vitest";
import { FIELD_TYPES, type FieldDef, type Schema } from "@/types/content";
import {
  fieldConfigurationIssues,
  isValidSchemaApi,
  schemaApiMessage,
  toFieldPayload,
  toSchemaPayload,
} from "./schema-payload";

const field = (overrides: Partial<FieldDef>): FieldDef => ({
  key: "field",
  name: "Field",
  type: "Text",
  ...overrides,
});

const schema: Schema = {
  id: "articles",
  name: "Articles",
  api: "articles",
  kind: "Collection Type",
  icon: "file",
  description: "Editorial content",
  version: 3,
  titleField: "title",
  createdAt: "2025-10-12T09:00:00.000Z",
  updatedAt: "2025-10-20T14:00:00.000Z",
  fields: [
    field({ key: "title", name: "Title", required: true, localized: true }),
    field({
      key: "tags",
      name: "Tags",
      type: "Multi-select",
      options: [" Design", "Engineering", "Design", ""],
    }),
    field({
      key: "author",
      name: "Author",
      type: "Relation",
      target: "authors",
    }),
  ],
};

describe("schema API identifiers", () => {
  it("accepts lowercase dashed identifiers", () => {
    expect(isValidSchemaApi("sections-hero")).toBe(true);
    expect(schemaApiMessage("sections-hero")).toBeNull();
    expect(isValidSchemaApi("ab")).toBe(true);
  });

  it("rejects dots, leading digits, short and long values", () => {
    for (const value of ["sections.hero", "1articles", "a", "articles_"]) {
      expect(isValidSchemaApi(value)).toBe(false);
    }
    expect(isValidSchemaApi(`a${"b".repeat(64)}`)).toBe(false);
  });

  it("rejects the backend's reserved identifiers", () => {
    for (const value of ["admin", "users", "content-types", "settings"]) {
      expect(isValidSchemaApi(value)).toBe(false);
      expect(schemaApiMessage(value)).toContain("reserved");
    }
  });
});

describe("toFieldPayload", () => {
  it("keeps only the properties that apply to the field type", () => {
    const payload = toFieldPayload(
      field({
        key: "price",
        name: "Price",
        type: "Decimal",
        options: ["A"],
        target: "authors",
        cardinality: "many",
        min: 1,
        max: 9,
        minLength: 2,
        maxLength: 10,
        precision: 2,
        multiple: true,
        component: "sections-hero",
        components: ["sections-hero"],
        mediaTypes: ["Image"],
      }),
    );
    expect(payload).toEqual({
      key: "price",
      name: "Price",
      type: "Decimal",
      min: 1,
      max: 9,
      precision: 2,
    });
  });

  it("trims options, drops blanks and duplicates", () => {
    const payload = toFieldPayload(
      field({
        type: "Select",
        options: [" Design", "Engineering", "Design", "  "],
      }),
    );
    expect(payload.options).toEqual(["Design", "Engineering"]);
  });

  it("defaults relation cardinality to one and keeps the target", () => {
    expect(
      toFieldPayload(field({ type: "Relation", target: "authors" })),
    ).toEqual({
      key: "field",
      name: "Field",
      type: "Relation",
      target: "authors",
      cardinality: "one",
    });
  });

  it("adds component and dynamic zone targets only to their types", () => {
    expect(
      toFieldPayload(
        field({ type: "Component", component: "sections-hero" }),
      ).component,
    ).toBe("sections-hero");
    expect(
      toFieldPayload(
        field({
          type: "Dynamic Zone",
          components: ["sections-hero", "sections-cta"],
        }),
      ).components,
    ).toEqual(["sections-hero", "sections-cta"]);
    expect(
      toFieldPayload(field({ type: "Text", component: "sections-hero" }))
        .component,
    ).toBeUndefined();
  });

  it("marks multiple media and keeps allowed media kinds", () => {
    expect(
      toFieldPayload(
        field({ type: "Multiple Media", mediaTypes: ["Image", "Video"] }),
      ),
    ).toMatchObject({ multiple: true, mediaTypes: ["Image", "Video"] });
    expect(
      toFieldPayload(field({ type: "Media", mediaTypes: ["Image"] })).multiple,
    ).toBeUndefined();
  });

  it("drops empty values, false flags and unknown media kinds", () => {
    const payload = toFieldPayload(
      field({
        type: "Media",
        help: "   ",
        mediaTypes: ["Image"],
      }),
    );
    expect(payload).not.toHaveProperty("required");
    expect(payload).not.toHaveProperty("help");
    expect(payload).not.toHaveProperty("min");
    expect(payload).not.toHaveProperty("options");
  });

  it("emits only backend properties for every field type", () => {
    const allowed = new Set([
      "key",
      "name",
      "type",
      "required",
      "localized",
      "help",
      "options",
      "target",
      "cardinality",
      "min",
      "max",
      "minLength",
      "maxLength",
      "precision",
      "multiple",
      "component",
      "components",
      "mediaTypes",
      "legacy",
    ]);
    for (const type of FIELD_TYPES) {
      const payload = toFieldPayload(
        field({
          type,
          options: ["A"],
          target: "authors",
          cardinality: "one",
          min: 0,
          max: 10,
          minLength: 1,
          maxLength: 40,
          precision: 2,
          multiple: true,
          component: "sections-hero",
          components: ["sections-hero"],
          mediaTypes: ["Image"],
        }),
      );
      for (const key of Object.keys(payload)) {
        expect(allowed.has(key)).toBe(true);
      }
    }
  });
});

describe("toSchemaPayload", () => {
  it("uses uid and apiId and never sends timestamps or version", () => {
    const payload = toSchemaPayload(schema);
    expect(payload.uid).toBe("articles");
    expect(payload.apiId).toBe("articles");
    expect(payload).not.toHaveProperty("createdAt");
    expect(payload).not.toHaveProperty("updatedAt");
    expect(payload).not.toHaveProperty("version");
    expect(payload).not.toHaveProperty("id");
    expect(payload.fields).toHaveLength(3);
  });

  it("drops blank metadata", () => {
    const payload = toSchemaPayload({
      ...schema,
      icon: " ",
      description: "",
      titleField: "",
    });
    expect(payload).not.toHaveProperty("icon");
    expect(payload).not.toHaveProperty("description");
    expect(payload).not.toHaveProperty("titleField");
  });
});

describe("fieldConfigurationIssues", () => {
  it("requires options on option types", () => {
    expect(fieldConfigurationIssues(field({ type: "Select" }))).toEqual([
      "Add at least one option.",
    ]);
    expect(
      fieldConfigurationIssues(
        field({ type: "Radio", options: ["A", "A"] }),
      ),
    ).toEqual(["Remove blank or duplicate options."]);
    expect(
      fieldConfigurationIssues(
        field({ type: "Checkbox", options: ["A", "B"] }),
      ),
    ).toEqual([]);
  });

  it("requires a relation target, a component and dynamic zone components", () => {
    expect(fieldConfigurationIssues(field({ type: "Relation" }))).toEqual([
      "Choose the related content type.",
    ]);
    expect(fieldConfigurationIssues(field({ type: "Component" }))).toEqual([
      "Choose a component.",
    ]);
    expect(
      fieldConfigurationIssues(field({ type: "Dynamic Zone", components: [] })),
    ).toEqual(["Choose at least one component."]);
  });

  it("rejects an inverted numeric range", () => {
    expect(
      fieldConfigurationIssues(field({ type: "Number", min: 5, max: 1 })),
    ).toEqual(["The minimum must not be greater than the maximum."]);
  });
});
