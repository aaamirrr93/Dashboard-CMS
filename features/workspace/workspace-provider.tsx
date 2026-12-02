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
import { isAdminRole } from "@/lib/permissions";
import type {
  ApiClient,
  Webhook,
  WorkspaceConfig,
  WorkspaceRole,
} from "@/types/content";
import type { Entry, Role, Schema } from "@/types/workspace";

type WorkspaceContextValue = {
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
  /** The role record for the preview role id. */
  roleDefinition: WorkspaceRole | undefined;
  isAdmin: boolean;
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
  const roleDefinition = config.roles.find((item) => item.id === role);
  const isAdmin = isAdminRole(roleDefinition);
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
      schemas,
      setSchemas: storeSetSchemas,
      entries,
      setEntries: storeSetEntries,
      apiClients,
      setApiClients: storeSetApiClients,
      webhooks,
      setWebhooks: storeSetWebhooks,
      config,
      setConfig: storeSetConfig,
      role,
      setRole: storeSetRole,
      roleDefinition,
      isAdmin,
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
      config,
      role,
      roleDefinition,
      isAdmin,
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
