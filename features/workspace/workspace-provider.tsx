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
  getServerSnapshot,
  getSnapshot,
  loadWorkspace,
  setApiClients as storeSetApiClients,
  setConfig as storeSetConfig,
  setEntries as storeSetEntries,
  setRole as storeSetRole,
  onStoreError,
  setSchemas as storeSetSchemas,
  setWebhooks as storeSetWebhooks,
  subscribe,
} from "@/lib/workspace-store";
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
  PermissionAction,
  PermissionModule,
  Webhook,
  WorkspaceConfig,
  WorkspaceRole,
} from "@/types/content";
import type { Entry, Role, Schema } from "@/types/workspace";

type WorkspaceContextValue = {
  /** Which persistence backend this build uses. */
  mode: BackendMode;
  schemas: Schema[];
  setSchemas: (value: SetStateAction<Schema[]>) => Promise<void>;
  entries: Entry[];
  setEntries: (value: SetStateAction<Entry[]>) => Promise<void>;
  apiClients: ApiClient[];
  setApiClients: (value: SetStateAction<ApiClient[]>) => Promise<void>;
  webhooks: Webhook[];
  setWebhooks: (value: SetStateAction<Webhook[]>) => Promise<void>;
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
  const { schemas, entries, apiClients, webhooks, config, role } =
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
      entries,
      setEntries: storeSetEntries,
      apiClients,
      setApiClients: storeSetApiClients,
      webhooks,
      setWebhooks: storeSetWebhooks,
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
