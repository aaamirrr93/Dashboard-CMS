"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type SetStateAction,
} from "react";
import {
  createEntry as storeCreateEntry,
  createSchema as storeCreateSchema,
  createTranslation as storeCreateTranslation,
  deleteEntry as storeDeleteEntry,
  deleteSchema as storeDeleteSchema,
  getServerSnapshot,
  getSnapshot,
  listPublishingQueue as storeListPublishingQueue,
  listTranslations as storeListTranslations,
  loadWorkspace,
  reloadEntry as storeReloadEntry,
  saveSchema as storeSaveSchema,
  setApiClients as storeSetApiClients,
  setConfig as storeSetConfig,
  setEntries as storeSetEntries,
  setEntryStatus as storeSetEntryStatus,
  setRole as storeSetRole,
  onStoreError,
  setSchemas as storeSetSchemas,
  setWebhooks as storeSetWebhooks,
  subscribe,
  updateEntry as storeUpdateEntry,
  uploadMedia as storeUploadMedia,
  updateMedia as storeUpdateMedia,
  deleteMedia as storeDeleteMedia,
  createWebhook as storeCreateWebhook,
  updateWebhook as storeUpdateWebhook,
  deleteWebhook as storeDeleteWebhook,
  testWebhook as storeTestWebhook,
  redeliverWebhook as storeRedeliverWebhook,
  refreshWebhooks as storeRefreshWebhooks,
  refreshMenus as storeRefreshMenus,
  createMenu as storeCreateMenu,
  updateMenu as storeUpdateMenu,
  deleteMenu as storeDeleteMenu,
  refreshUsers as storeRefreshUsers,
  createUser as storeCreateUser,
  updateUser as storeUpdateUser,
  refreshApiClients as storeRefreshApiClients,
  createApiClient as storeCreateApiClient,
  updateApiClient as storeUpdateApiClient,
  deleteApiClient as storeDeleteApiClient,
  rotateApiClient as storeRotateApiClient,
} from "@/lib/workspace-store";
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
import {
  getAuthServerSnapshot,
  getAuthSnapshot,
  loadSession,
  reloadRoles,
  signOutSession,
  subscribeAuth,
  type SessionStatus,
} from "@/lib/auth-store";
import { BACKEND_MODE, type BackendMode } from "@/lib/backend-mode";
import { hasPermission } from "@/lib/permissions";
import type { SessionUser } from "@/lib/api/auth";
import type {
  ApiClient,
  Asset,
  MenuDefinition,
  PermissionAction,
  PermissionModule,
  Webhook,
  WorkspaceConfig,
  WorkspaceRole,
  WorkspaceUser,
} from "@/types/content";
import type { Entry, Role, Schema } from "@/types/workspace";

type WorkspaceContextValue = {
  /** Which persistence backend this build uses. */
  mode: BackendMode;
  schemas: Schema[];
  setSchemas: (value: SetStateAction<Schema[]>) => Promise<void>;
  createSchema: (schema: Schema) => Promise<Schema>;
  saveSchema: (schema: Schema, fieldsOnly?: boolean) => Promise<Schema>;
  deleteSchema: (schema: Schema) => Promise<void>;
  entries: Entry[];
  setEntries: (value: SetStateAction<Entry[]>) => Promise<void>;
  createEntry: (input: CreateEntryInput) => Promise<Entry>;
  updateEntry: (id: string, input: UpdateEntryInput) => Promise<Entry>;
  deleteEntry: (id: string) => Promise<void>;
  reloadEntry: (id: string) => Promise<Entry>;
  setEntryStatus: (
    id: string,
    action: EntryAction,
    options?: EntryActionOptions,
  ) => Promise<Entry>;
  listTranslations: (id: string) => Promise<Entry[]>;
  createTranslation: (
    id: string,
    input: CreateTranslationInput,
  ) => Promise<Entry>;
  listPublishingQueue: (kind: PublishingQueueKind) => Promise<Entry[]>;
  assets: Asset[];
  uploadMedia: (input: MediaUploadInput) => Promise<MediaRecord>;
  updateMedia: (id: string, input: MediaUpdateInput) => Promise<MediaRecord>;
  deleteMedia: (id: string) => Promise<void>;
  apiClients: ApiClient[];
  setApiClients: (value: SetStateAction<ApiClient[]>) => Promise<void>;
  refreshApiClients: () => Promise<void>;
  createApiClient: (input: CreateApiClientInput) => Promise<ApiClientTokenResult>;
  updateApiClient: (id: string, input: UpdateApiClientInput) => Promise<ApiClient>;
  deleteApiClient: (id: string) => Promise<void>;
  rotateApiClient: (id: string) => Promise<ApiClientTokenResult>;
  webhooks: Webhook[];
  setWebhooks: (value: SetStateAction<Webhook[]>) => Promise<void>;
  createWebhook: (input: CreateWebhookInput) => Promise<WebhookCreateResult>;
  updateWebhook: (id: string, input: UpdateWebhookInput) => Promise<Webhook>;
  deleteWebhook: (id: string) => Promise<void>;
  testWebhook: (id: string) => Promise<void>;
  redeliverWebhook: (deliveryId: string) => Promise<void>;
  refreshWebhooks: () => Promise<void>;
  refreshMenus: () => Promise<void>;
  createMenu: (input: CreateMenuInput) => Promise<MenuDefinition>;
  updateMenu: (uid: string, input: UpdateMenuInput) => Promise<MenuDefinition>;
  deleteMenu: (uid: string) => Promise<void>;
  refreshUsers: () => Promise<void>;
  createUser: (input: CreateUserInput) => Promise<WorkspaceUser>;
  updateUser: (id: string, input: UpdateUserInput) => Promise<WorkspaceUser>;
  config: WorkspaceConfig;
  setConfig: (value: SetStateAction<WorkspaceConfig>) => Promise<void>;
  role: Role;
  setRole: (role: Role) => Promise<void>;
  /** The role record that gates this screen. */
  roleDefinition: WorkspaceRole | undefined;
  /** The signed-in server user, when the HTTP backend is in use. */
  sessionUser: SessionUser | null;
  sessionStatus: SessionStatus;
  /** Effective permission check for the current user. */
  can: (moduleName: PermissionModule, action: PermissionAction) => boolean;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<WorkspaceRole[]>;
  logs: string[];
  toast: string;
  notify: (message: string) => void;
  dismissToast: () => void;
  unread: boolean;
  markAllRead: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { schemas, entries, assets, apiClients, webhooks, config, role } =
    useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const auth = useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getAuthServerSnapshot,
  );
  const http = BACKEND_MODE === "http";

  const localRoleDefinition = config.roles.find((item) => item.id === role);
  // In HTTP mode the backend roles and the signed-in user's grants are the
  // source of truth; the local preview role is not used.
  const roleDefinition = http ? (auth.role ?? undefined) : localRoleDefinition;
  const effectiveConfig = useMemo<WorkspaceConfig>(
    () => (http ? { ...config, roles: auth.roles } : config),
    [http, config, auth.roles],
  );

  const can = useCallback(
    (moduleName: PermissionModule, action: PermissionAction) =>
      hasPermission(roleDefinition, moduleName, action),
    [roleDefinition],
  );

  const signOut = useCallback(async () => {
    if (http) await signOutSession();
  }, [http]);

  const refreshRoles = useCallback(async () => reloadRoles(), []);

  const [logs, setLogs] = useState<string[]>([]);
  const [toast, setToast] = useState("");
  const [unread, setUnread] = useState(true);

  const notify = useCallback((message: string) => {
    setToast(message);
    setLogs((previous) => [
      `${message} · ${new Date().toLocaleTimeString()}`,
      ...previous,
    ]);
  }, []);

  const dismissToast = useCallback(() => setToast(""), []);
  const markAllRead = useCallback(() => setUnread(false), []);

  useEffect(() => {
    void loadSession();
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, []);

  // The backend needs the session before it answers workspace reads. Retry
  // once sign-in succeeds; local storage never waits for a session.
  useEffect(() => {
    if (http && auth.status === "authenticated") void loadWorkspace();
  }, [http, auth.status]);

  useEffect(() => onStoreError(notify), [notify]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      mode: BACKEND_MODE,
      schemas,
      setSchemas: storeSetSchemas,
      createSchema: storeCreateSchema,
      saveSchema: storeSaveSchema,
      deleteSchema: storeDeleteSchema,
      entries,
      setEntries: storeSetEntries,
      createEntry: storeCreateEntry,
      updateEntry: storeUpdateEntry,
      deleteEntry: storeDeleteEntry,
      reloadEntry: storeReloadEntry,
      setEntryStatus: storeSetEntryStatus,
      listTranslations: storeListTranslations,
      createTranslation: storeCreateTranslation,
      listPublishingQueue: storeListPublishingQueue,
      assets,
      uploadMedia: storeUploadMedia,
      updateMedia: storeUpdateMedia,
      deleteMedia: storeDeleteMedia,
      apiClients,
      setApiClients: storeSetApiClients,
      refreshApiClients: storeRefreshApiClients,
      createApiClient: storeCreateApiClient,
      updateApiClient: storeUpdateApiClient,
      deleteApiClient: storeDeleteApiClient,
      rotateApiClient: storeRotateApiClient,
      webhooks,
      setWebhooks: storeSetWebhooks,
      createWebhook: storeCreateWebhook,
      updateWebhook: storeUpdateWebhook,
      deleteWebhook: storeDeleteWebhook,
      testWebhook: storeTestWebhook,
      redeliverWebhook: storeRedeliverWebhook,
      refreshWebhooks: storeRefreshWebhooks,
      refreshMenus: storeRefreshMenus,
      createMenu: storeCreateMenu,
      updateMenu: storeUpdateMenu,
      deleteMenu: storeDeleteMenu,
      refreshUsers: storeRefreshUsers,
      createUser: storeCreateUser,
      updateUser: storeUpdateUser,
      config: effectiveConfig,
      setConfig: storeSetConfig,
      role: roleDefinition?.id ?? role,
      setRole: storeSetRole,
      roleDefinition,
      sessionUser: auth.user,
      sessionStatus: auth.status,
      can,
      signOut,
      refreshRoles,
      logs,
      toast,
      notify,
      dismissToast,
      unread,
      markAllRead,
    }),
    [
      schemas,
      entries,
      assets,
      apiClients,
      webhooks,
      effectiveConfig,
      role,
      roleDefinition,
      auth.user,
      auth.status,
      can,
      signOut,
      refreshRoles,
      logs,
      toast,
      notify,
      dismissToast,
      unread,
      markAllRead,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return context;
}
