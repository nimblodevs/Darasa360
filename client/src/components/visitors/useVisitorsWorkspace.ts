import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import {
  getVisitorSettings,
  listStudentPassouts,
  listVisitorLogs,
  listVisitorPreregistrations,
  listVisitorWatchlist,
  updateVisitorSettings,
} from '@/lib/visitorsApi';
import type {
  StudentPassout,
  VisitorLog,
  VisitorPreregistration,
  VisitorSettings,
  VisitorWatchlistEntry,
} from '@/types/types';

const DEFAULT_TENANT_ID = '10000001-0000-4000-8000-000000000001';

export function useVisitorsWorkspace() {
  const {
    tenant,
    isAdmin,
    isPlatformAdmin,
    can,
    canAction,
    canManageTenantModule,
    scopedBranches,
    currentBranchId,
    setCurrentBranchId,
    branchName,
  } = useWorkspace();

  const tenantId = tenant?.id || DEFAULT_TENANT_ID;
  const hasAccess = can('visitors') || isAdmin || isPlatformAdmin;
  const canManageVisitors =
    canManageTenantModule('visitors') ||
    canAction('visitors', 'edit') ||
    canAction('visitors', 'add') ||
    isAdmin ||
    isPlatformAdmin;
  const branchId = currentBranchId === ALL_BRANCHES ? '' : currentBranchId;

  const [settings, setSettings] = useState<VisitorSettings | null>(null);
  const [logs, setLogs] = useState<VisitorLog[]>([]);
  const [preregistrations, setPreregistrations] = useState<VisitorPreregistration[]>([]);
  const [watchlist, setWatchlist] = useState<VisitorWatchlistEntry[]>([]);
  const [passouts, setPassouts] = useState<StudentPassout[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<boolean> => {
    if (!hasAccess) {
      setLoading(false);
      return true;
    }
    try {
      setLoading(true);
      const st = await getVisitorSettings(tenantId);
      setSettings(st);
      if (!st.isEnabled) {
        setLogs([]);
        setPreregistrations([]);
        setWatchlist([]);
        setPassouts([]);
        setError(null);
        return true;
      }
      const [logList, preregList, wlList, passoutList] = await Promise.all([
        listVisitorLogs(tenantId),
        listVisitorPreregistrations(tenantId),
        listVisitorWatchlist(tenantId),
        listStudentPassouts(tenantId),
      ]);
      setLogs(logList);
      setPreregistrations(preregList);
      setWatchlist(wlList);
      setPassouts(passoutList);
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load visitor management records.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [hasAccess, tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleVisitors(enabled: boolean): Promise<void> {
    setSaving(true);
    try {
      const updated = await updateVisitorSettings(tenantId, { isEnabled: enabled });
      setSettings(updated);
      toast.success(
        enabled ? 'Visitors Management module enabled.' : 'Visitors Management module disabled.'
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update visitor settings.');
    } finally {
      setSaving(false);
    }
  }

  return {
    tenant,
    tenantId,
    scopedBranches,
    currentBranchId,
    setCurrentBranchId,
    branchId,
    branchName,
    isAdmin,
    isPlatformAdmin,
    hasAccess,
    canManageVisitors,
    settings,
    logs,
    preregistrations,
    watchlist,
    passouts,
    loading,
    saving,
    error,
    load,
    toggleVisitors,
  };
}

export type VisitorsWorkspaceState = ReturnType<typeof useVisitorsWorkspace>;
