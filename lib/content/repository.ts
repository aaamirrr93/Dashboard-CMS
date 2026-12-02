import type {
  ApiClient,
  Entry,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceSnapshot,
} from "@/types/content";

/**
 * Backend-agnostic content persistence contract.
 *
 * Every method is asynchronous so the local-storage implementation and a
 * future HTTP implementation are interchangeable. Views read through the
 * store, which uses this seam; nothing else touches storage directly.
 */
export type ContentRepository = {
  loadWorkspace(): Promise<WorkspaceSnapshot>;
  saveSchemas(schemas: Schema[]): Promise<Schema[]>;
  saveEntries(entries: Entry[]): Promise<Entry[]>;
  saveApiClients(clients: ApiClient[]): Promise<ApiClient[]>;
  saveWebhooks(webhooks: Webhook[]): Promise<Webhook[]>;
  saveConfig(config: WorkspaceConfig): Promise<WorkspaceConfig>;
  saveRole(role: RoleId): Promise<RoleId>;
};
