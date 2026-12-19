import type { SetStateAction } from "react";
import { createSeedSnapshot, getContentRepository } from "@/lib/content";
import { withDerivedTitles } from "@/lib/content/title";
import { workspaceSeed } from "@/lib/seed-data";
import type {
  ApiClient,
  Asset,
  Entry,
  MenuDefinition,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceUser,
} from "@/types/content";
import type {
  ApiClientTokenResult,
  CreateApiClientInput,
  CreateEntryInput,
  CreateMenuInput,
  CreateTranslationInput,
  CreateUserInput,
  CreateWebhookInput,
  EntryAction,
  EntryActionOptions,
  MediaRecord,
  MediaUpdateInput,
  MediaUploadInput,
  PublishingQueueKind,
  UpdateApiClientInput,
  UpdateEntryInput,
  UpdateMenuInput,
  UpdateUserInput,
  UpdateWebhookInput,
  WebhookCreateResult,
} from "@/lib/content/repository";

export type WorkspaceState = {
  schemas: Schema[];
  entries: Entry[];
  assets: Asset[];
  apiClients: ApiClient[];
  webhooks: Webhook[];
  config: WorkspaceConfig;
  role: RoleId;
};

function createServerState(): WorkspaceState {
  const seed = createSeedSnapshot(workspaceSeed);
  return {
    schemas: seed.schemas,
    entries: seed.entries,
    assets: seed.assets,
    apiClients: seed.apiClients,
    webhooks: seed.webhooks,
    config: seed.config,
    role: seed.role,
  };
}

/**
 * The server snapshot is also the first client render, so the server markup
 * and the hydrated markup agree: both show the seed content until
 * `loadWorkspace()` resolves.
 */
const SERVER_STATE: WorkspaceState = createServerState();

let state: WorkspaceState = SERVER_STATE;
const listeners = new Set<() => void>();
const errorListeners = new Set<(message: string) => void>();

function publish(patch: Partial<WorkspaceState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function reportError(message: string) {
  errorListeners.forEach((listener) => listener(message));
}

/**
 * Subscribes to persistence failures. The provider turns them into a toast;
 * the store itself never depends on React state.
 */
export function onStoreError(listener: (message: string) => void) {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
}

function messageFor(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "The workspace could not save your changes.";
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot(): WorkspaceState {
  return state;
}

export function getServerSnapshot(): WorkspaceState {
  return SERVER_STATE;
}

let loadPromise: Promise<void> | null = null;

/**
 * Loads the workspace from the repository. Called once from the provider on
 * mount; repeated calls share the first promise.
 */
export function loadWorkspace(): Promise<void> {
  if (!loadPromise) {
    loadPromise = getContentRepository(workspaceSeed)
      .loadWorkspace()
      .then((snapshot) => {
        publish({
          schemas: snapshot.schemas,
          entries: snapshot.entries,
          assets: snapshot.assets,
          apiClients: snapshot.apiClients,
          webhooks: snapshot.webhooks,
          config: snapshot.config,
          role: snapshot.role,
        });
      })
      .catch((error: unknown) => {
        reportError(messageFor(error));
        // A failed load (for example before sign-in in HTTP mode) may be
        // retried once the session is available.
        loadPromise = null;
      });
  }
  return loadPromise;
}

let queue: Promise<void> = Promise.resolve();

/**
 * The latest requested value of each collection. Updaters read from here so
 * that two synchronous `setEntries` calls compose like React state updates,
 * even while the first write is still in flight.
 */
let entriesBuffer: Entry[] | null = null;
let schemasBuffer: Schema[] | null = null;
let assetsBuffer: Asset[] | null = null;
let apiClientsBuffer: ApiClient[] | null = null;
let webhooksBuffer: Webhook[] | null = null;
let configBuffer: WorkspaceConfig | null = null;

/**
 * Runs one repository write in queue order.
 *
 * The returned promise settles once the write has committed or rolled back,
 * so call sites that care can await it. Failures are reported through the
 * error listeners rather than a rejection: call sites that ignore the promise
 * never produce an unhandled rejection, and the toast comes from the provider.
 */
function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task, task);
  const settled = run.catch((error: unknown) => {
    reportError(messageFor(error));
  });
  queue = settled;
  return settled;
}

/**
 * Saves the entry collection. Subscribers keep seeing the last persisted
 * snapshot until the write resolves, so a reader that does not await this
 * promise observes the pre-write state.
 */
export function setEntries(value: SetStateAction<Entry[]>): Promise<void> {
  const resolved =
    typeof value === "function" ? value(entriesBuffer ?? state.entries) : value;
  // Titles are derived here, in the one place every entry save passes through.
  const next = withDerivedTitles(resolved, schemasBuffer ?? state.schemas);
  entriesBuffer = next;
  return enqueueWrite(async () => {
    try {
      const saved = await getContentRepository(workspaceSeed).saveEntries(next);
      publish({ entries: saved });
    } catch (error) {
      entriesBuffer = null;
      throw error;
    }
  });
}

export function setSchemas(value: SetStateAction<Schema[]>): Promise<void> {
  const next =
    typeof value === "function" ? value(schemasBuffer ?? state.schemas) : value;
  schemasBuffer = next;
  return enqueueWrite(async () => {
    try {
      const saved = await getContentRepository(workspaceSeed).saveSchemas(next);
      publish({ schemas: saved });
    } catch (error) {
      schemasBuffer = null;
      throw error;
    }
  });
}

export function setApiClients(
  value: SetStateAction<ApiClient[]>,
): Promise<void> {
  const next =
    typeof value === "function"
      ? value(apiClientsBuffer ?? state.apiClients)
      : value;
  apiClientsBuffer = next;
  return enqueueWrite(async () => {
    try {
      const saved =
        await getContentRepository(workspaceSeed).saveApiClients(next);
      publish({ apiClients: saved });
    } catch (error) {
      apiClientsBuffer = null;
      throw error;
    }
  });
}

export function setWebhooks(value: SetStateAction<Webhook[]>): Promise<void> {
  const next =
    typeof value === "function"
      ? value(webhooksBuffer ?? state.webhooks)
      : value;
  webhooksBuffer = next;
  return enqueueWrite(async () => {
    try {
      const saved = await getContentRepository(workspaceSeed).saveWebhooks(next);
      publish({ webhooks: saved });
    } catch (error) {
      webhooksBuffer = null;
      throw error;
    }
  });
}

export function setConfig(
  value: SetStateAction<WorkspaceConfig>,
): Promise<void> {
  const next =
    typeof value === "function" ? value(configBuffer ?? state.config) : value;
  configBuffer = next;
  return enqueueWrite(async () => {
    try {
      const saved = await getContentRepository(workspaceSeed).saveConfig(next);
      publish({ config: saved });
    } catch (error) {
      configBuffer = null;
      throw error;
    }
  });
}

export function setRole(role: RoleId): Promise<void> {
  return enqueueWrite(async () => {
    const saved = await getContentRepository(workspaceSeed).saveRole(role);
    publish({ role: saved });
  });
}

/**
 * Runs one repository write in queue order and returns its result. Failures
 * are reported to the toast listeners and also rethrown, so a screen can show
 * the backend code (for example `CONCURRENT_MODIFICATION`).
 */
function enqueueResource<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  const settled = run.catch((error: unknown) => {
    reportError(messageFor(error));
    throw error;
  });
  queue = settled.then(
    () => undefined,
    () => undefined,
  );
  return settled;
}

function replaceEntry(next: Entry): void {
  const current = entriesBuffer ?? state.entries;
  entriesBuffer = current.some((entry) => entry.id === next.id)
    ? current.map((entry) => (entry.id === next.id ? next : entry))
    : [next, ...current];
  publish({ entries: entriesBuffer });
}

/** Creates a per-resource schema at the backend or in local storage. */
export function createSchema(schema: Schema): Promise<Schema> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).createSchema(schema);
    const next = [...(schemasBuffer ?? state.schemas), saved];
    schemasBuffer = next;
    publish({ schemas: next });
    return saved;
  });
}

/**
 * Saves a schema. `fieldsOnly` uses `PUT /{uid}/fields`, which is the endpoint
 * for a pure field-list change; otherwise metadata and fields are replaced.
 */
export function saveSchema(
  schema: Schema,
  fieldsOnly = false,
): Promise<Schema> {
  return enqueueResource(async () => {
    const repository = getContentRepository(workspaceSeed);
    const current = schemasBuffer ?? state.schemas;
    const exists = current.some((item) => item.id === schema.id);
    const saved = !exists
      ? await repository.createSchema(schema)
      : fieldsOnly
        ? await repository.saveSchemaFields(schema)
        : await repository.updateSchema(schema);
    const next = exists
      ? current.map((item) => (item.id === saved.id ? saved : item))
      : [...current, saved];
    schemasBuffer = next;
    publish({ schemas: next });
    return saved;
  });
}

export function deleteSchema(schema: Schema): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).deleteSchema(schema);
    const next = (schemasBuffer ?? state.schemas).filter(
      (item) => item.id !== schema.id,
    );
    schemasBuffer = next;
    publish({ schemas: next });
  });
}

export function createEntry(input: CreateEntryInput): Promise<Entry> {
  return enqueueResource(async () => {
    const created = await getContentRepository(workspaceSeed).createEntry(input);
    replaceEntry(created);
    return created;
  });
}

export function updateEntry(
  id: string,
  input: UpdateEntryInput,
): Promise<Entry> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).updateEntry(id, input);
    replaceEntry(saved);
    return saved;
  });
}

export function deleteEntry(id: string): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).deleteEntry(id);
    const next = (entriesBuffer ?? state.entries).filter(
      (entry) => entry.id !== id,
    );
    entriesBuffer = next;
    publish({ entries: next });
  });
}

export function setEntryStatus(
  id: string,
  action: EntryAction,
  options?: EntryActionOptions,
): Promise<Entry> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).setEntryStatus(
      id,
      action,
      options,
    );
    replaceEntry(saved);
    return saved;
  });
}

/** Re-reads one entry, e.g. after a `CONCURRENT_MODIFICATION` conflict. */
export function reloadEntry(id: string): Promise<Entry> {
  return enqueueResource(async () => {
    const fresh = await getContentRepository(workspaceSeed).getEntry(id);
    replaceEntry(fresh);
    return fresh;
  });
}

export function listTranslations(id: string): Promise<Entry[]> {
  return getContentRepository(workspaceSeed).listTranslations(id);
}

export function createTranslation(
  id: string,
  input: CreateTranslationInput,
): Promise<Entry> {
  return enqueueResource(async () => {
    const created = await getContentRepository(workspaceSeed).createTranslation(
      id,
      input,
    );
    replaceEntry(created);
    return created;
  });
}

export function listPublishingQueue(
  kind: PublishingQueueKind,
): Promise<Entry[]> {
  return getContentRepository(workspaceSeed).listPublishingQueue(kind);
}

export function uploadMedia(input: MediaUploadInput): Promise<MediaRecord> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).uploadMedia(input);
    const next = [saved as Asset, ...(assetsBuffer ?? state.assets)];
    assetsBuffer = next;
    publish({ assets: next });
    return saved;
  });
}

export function updateMedia(
  id: string,
  input: MediaUpdateInput,
): Promise<MediaRecord> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).updateMedia(id, input);
    const next = (assetsBuffer ?? state.assets).map((asset) =>
      asset.id === id ? (saved as Asset) : asset,
    );
    assetsBuffer = next;
    publish({ assets: next });
    return saved;
  });
}

export function deleteMedia(id: string): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).deleteMedia(id);
    const next = (assetsBuffer ?? state.assets).filter(
      (asset) => asset.id !== id,
    );
    assetsBuffer = next;
    publish({ assets: next });
  });
}

export function createWebhook(
  input: CreateWebhookInput,
): Promise<WebhookCreateResult> {
  return enqueueResource(async () => {
    const result = await getContentRepository(workspaceSeed).createWebhook(input);
    const next = [result.webhook, ...(webhooksBuffer ?? state.webhooks)];
    webhooksBuffer = next;
    publish({ webhooks: next });
    return result;
  });
}

export function updateWebhook(
  id: string,
  input: UpdateWebhookInput,
): Promise<Webhook> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).updateWebhook(id, input);
    const next = (webhooksBuffer ?? state.webhooks).map((webhook) =>
      webhook.id === id ? saved : webhook,
    );
    webhooksBuffer = next;
    publish({ webhooks: next });
    return saved;
  });
}

export function deleteWebhook(id: string): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).deleteWebhook(id);
    const next = (webhooksBuffer ?? state.webhooks).filter(
      (webhook) => webhook.id !== id,
    );
    webhooksBuffer = next;
    publish({ webhooks: next });
  });
}

export function refreshWebhooks(): Promise<void> {
  return enqueueResource(async () => {
    const next = await getContentRepository(workspaceSeed).listWebhooks();
    webhooksBuffer = next;
    publish({ webhooks: next });
  });
}

export function testWebhook(id: string): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).testWebhook(id);
    const next = await getContentRepository(workspaceSeed).listWebhooks();
    webhooksBuffer = next;
    publish({ webhooks: next });
  });
}

export function redeliverWebhook(deliveryId: string): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).redeliverWebhook(deliveryId);
    const next = await getContentRepository(workspaceSeed).listWebhooks();
    webhooksBuffer = next;
    publish({ webhooks: next });
  });
}

function publishConfig(patch: Partial<WorkspaceConfig>): void {
  const next = { ...(configBuffer ?? state.config), ...patch };
  configBuffer = next;
  publish({ config: next });
}

export function refreshMenus(): Promise<void> {
  return enqueueResource(async () => {
    const menus = await getContentRepository(workspaceSeed).listMenus();
    publishConfig({ menus });
  });
}

export function createMenu(
  input: CreateMenuInput,
): Promise<MenuDefinition> {
  return enqueueResource(async () => {
    const created = await getContentRepository(workspaceSeed).createMenu(input);
    const menus = [...(configBuffer ?? state.config).menus, created];
    publishConfig({ menus });
    return created;
  });
}

export function updateMenu(
  uid: string,
  input: UpdateMenuInput,
): Promise<MenuDefinition> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).updateMenu(uid, input);
    const menus = (configBuffer ?? state.config).menus.map((menu) =>
      menu.id === saved.id ? saved : menu,
    );
    publishConfig({ menus });
    return saved;
  });
}

export function deleteMenu(uid: string): Promise<void> {
  return enqueueResource(async () => {
    await getContentRepository(workspaceSeed).deleteMenu(uid);
    const menus = (configBuffer ?? state.config).menus.filter(
      (menu) => menu.id !== uid && menu.uid !== uid,
    );
    publishConfig({ menus });
  });
}

export function refreshUsers(): Promise<void> {
  return enqueueResource(async () => {
    const users = await getContentRepository(workspaceSeed).listUsers();
    publishConfig({ users });
  });
}

export function createUser(input: CreateUserInput): Promise<WorkspaceUser> {
  return enqueueResource(async () => {
    const created = await getContentRepository(workspaceSeed).createUser(input);
    const users = [...(configBuffer ?? state.config).users, created];
    publishConfig({ users });
    return created;
  });
}

export function updateUser(
  id: string,
  input: UpdateUserInput,
): Promise<WorkspaceUser> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).updateUser(id, input);
    const users = (configBuffer ?? state.config).users.map((user) =>
      user.id === saved.id ? saved : user,
    );
    publishConfig({ users });
    return saved;
  });
}

export function refreshApiClients(): Promise<void> {
  return enqueueResource(async () => {
    const clients = await getContentRepository(workspaceSeed).listApiClients();
    apiClientsBuffer = clients;
    publish({ apiClients: clients });
  });
}

export function createApiClient(
  input: CreateApiClientInput,
): Promise<ApiClientTokenResult> {
  return enqueueResource(async () => {
    const result = await getContentRepository(workspaceSeed).createApiClient(input);
    const clients = [result.client, ...(apiClientsBuffer ?? state.apiClients)];
    apiClientsBuffer = clients;
    publish({ apiClients: clients });
    return result;
  });
}

export function updateApiClient(
  id: string,
  input: UpdateApiClientInput,
): Promise<ApiClient> {
  return enqueueResource(async () => {
    const saved = await getContentRepository(workspaceSeed).updateApiClient(id, input);
    const clients = (apiClientsBuffer ?? state.apiClients).map((client) =>
      client.id === id ? saved : client,
    );
    apiClientsBuffer = clients;
    publish({ apiClients: clients });
    return saved;
  });
}

export function deleteApiClient(id: string): Promise<void> {
  return enqueueResource(async () => {
    const repository = getContentRepository(workspaceSeed);
    await repository.deleteApiClient(id);
    const clients = await repository.listApiClients();
    apiClientsBuffer = clients;
    publish({ apiClients: clients });
  });
}

export function rotateApiClient(id: string): Promise<ApiClientTokenResult> {
  return enqueueResource(async () => {
    const result = await getContentRepository(workspaceSeed).rotateApiClient(id);
    const clients = (apiClientsBuffer ?? state.apiClients).map((client) =>
      client.id === id ? result.client : client,
    );
    apiClientsBuffer = clients;
    publish({ apiClients: clients });
    return result;
  });
}
