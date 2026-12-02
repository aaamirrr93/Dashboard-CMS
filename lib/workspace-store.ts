import type { SetStateAction } from "react";
import { createSeedSnapshot, getContentRepository } from "@/lib/content";
import { workspaceSeed } from "@/lib/seed-data";
import type {
  Entry,
  RoleId,
  Schema,
  WorkspaceConfig,
} from "@/types/content";

export type WorkspaceState = {
  schemas: Schema[];
  entries: Entry[];
  config: WorkspaceConfig;
  role: RoleId;
};

function createServerState(): WorkspaceState {
  const seed = createSeedSnapshot(workspaceSeed);
  return {
    schemas: seed.schemas,
    entries: seed.entries,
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
          config: snapshot.config,
          role: snapshot.role,
        });
      })
      .catch((error: unknown) => {
        reportError(messageFor(error));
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
  const next =
    typeof value === "function" ? value(entriesBuffer ?? state.entries) : value;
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
