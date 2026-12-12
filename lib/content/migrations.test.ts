import { describe, expect, it } from "vitest";
import { workspaceSeed } from "@/lib/seed-data";
import type { WorkspaceSnapshot } from "@/types/content";
import { WORKSPACE_VERSION, restoreSnapshot } from "./migrations";

const ISO = "2025-10-12T09:00:00.000Z";

function v4Payload(overrides: Record<string, unknown> = {}) {
  return {
    version: 4,
    schemas: [
      {
        id: "sections-hero",
        name: "Hero Section",
        api: "sections.hero",
        kind: "Component",
        icon: "layout",
        description: "",
        version: 1,
        fields: [{ key: "heading", name: "Heading", type: "Text" }],
        createdAt: ISO,
        updatedAt: ISO,
      },
      {
        id: "pages",
        name: "Pages",
        api: "pages",
        kind: "Collection Type",
        icon: "layers",
        description: "",
        version: 3,
        fields: [
          { key: "page_name", name: "Page name", type: "Text", required: true },
          {
            key: "sections",
            name: "Sections",
            type: "Dynamic Zone",
            components: ["sections.hero"],
          },
        ],
        createdAt: ISO,
        updatedAt: ISO,
      },
    ],
    entries: [
      {
        id: "entry-1",
        type: "pages",
        title: "About us",
        status: "Published",
        authorId: "user-1",
        locale: "en",
        createdAt: ISO,
        updatedAt: ISO,
        data: {
          page_name: "About us",
          sections: [
            {
              id: "block-1",
              component: "sections.hero",
              fields: { heading: "Hello" },
            },
          ],
        },
      },
    ],
    assets: [],
    apiClients: [],
    webhooks: [],
    config: workspaceSeed.config,
    role: "administrator",
    migrations: [],
    ...overrides,
  };
}

describe("version 4 migration", () => {
  it("renames dotted api values and keeps the schema id stable", () => {
    const { snapshot, migrated } = restoreSnapshot(v4Payload(), workspaceSeed);
    expect(migrated).toBe(true);
    expect(snapshot.version).toBe(WORKSPACE_VERSION);
    expect(snapshot.schemas[0]).toMatchObject({
      id: "sections-hero",
      api: "sections-hero",
    });
    expect(snapshot.migrations.at(-1)?.version).toBe(WORKSPACE_VERSION);
  });

  it("rewrites field and block references to the renamed identifier", () => {
    const { snapshot } = restoreSnapshot(v4Payload(), workspaceSeed);
    const page = snapshot.schemas.find((schema) => schema.id === "pages");
    expect(page?.fields[1].components).toEqual(["sections-hero"]);
    const block = (
      snapshot.entries[0].data.sections as Array<{ component: string }>
    )[0];
    expect(block.component).toBe("sections-hero");
  });

  it("sets a title field when one is missing", () => {
    const { snapshot } = restoreSnapshot(v4Payload(), workspaceSeed);
    const page = snapshot.schemas.find((schema) => schema.id === "pages");
    expect(page?.titleField).toBe("page_name");
  });

  it("replaces a reserved api identifier and a note-less payload", () => {
    const payload = v4Payload();
    payload.schemas = [
      { ...payload.schemas[0], id: "users", api: "users" },
    ] as typeof payload.schemas;
    payload.entries = [];
    const { snapshot } = restoreSnapshot(payload, workspaceSeed);
    expect(snapshot.schemas[0].api).toBe("users-type");
    expect(snapshot.migrations).toHaveLength(1);
  });

  it("reads a version 5 payload as written", () => {
    const { snapshot } = restoreSnapshot(
      {
        ...v4Payload(),
        version: WORKSPACE_VERSION,
      } as unknown as WorkspaceSnapshot,
      workspaceSeed,
    );
    expect(snapshot.migrations).toEqual([]);
    expect(snapshot.schemas[0].api).toBe("sections.hero");
  });
});
