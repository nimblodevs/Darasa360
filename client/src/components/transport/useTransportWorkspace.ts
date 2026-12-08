import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ALL_BRANCHES, useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchProfiles } from '@/lib/api';
import {
  getTransportSettings,
  updateTransportSettings,
  listTransportVehicles,
  listTransportRoutes,
  listTransportEnrolments,
  listTransportTrips,
  listTransportCrew,
  listTransportIncidents,
} from '@/lib/transportApi';
import type {
  Profile,
  TransportSettings,
  Vehicle,
  Route,
  TransportEnrolment,
  TransportTrip,
  TransportCrew,
  TransportIncident,
} from '@/types/types';

const DEFAULT_TENANT_ID = '10000001-0000-4000-8000-000000000001';

export function useTransportWorkspace() {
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
  const hasAccess = can('transport') || isAdmin || isPlatformAdmin;
  const canManageTransport =
    canManageTenantModule('transport') || canAction('transport', 'edit') || isAdmin || isPlatformAdmin;
  const branchId =
    currentBranchId === ALL_BRANCHES ? '' : currentBranchId;

  const [settings, setSettings] = useState<TransportSettings | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [enrolments, setEnrolments] = useState<TransportEnrolment[]>([]);
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [crew, setCrew] = useState<TransportCrew[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<Profile[]>([]);
  const [incidents, setIncidents] = useState<TransportIncident[]>([]);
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
      const st = await getTransportSettings(tenantId);
      setSettings(st);

      if (!st.isEnabled) {
        setVehicles([]);
        setRoutes([]);
        setEnrolments([]);
        setTrips([]);
        setCrew([]);
        setStaffProfiles([]);
        setIncidents([]);
        setError(null);
        return true;
      }

      const [vList, rList, eList, tList, cList, pList, iList] = await Promise.all([
        listTransportVehicles(tenantId),
        listTransportRoutes(tenantId),
        listTransportEnrolments(tenantId),
        listTransportTrips(tenantId),
        listTransportCrew(tenantId),
        fetchProfiles(tenantId).catch(() => [] as Profile[]),
        listTransportIncidents(tenantId),
      ]);

      setVehicles(vList);
      setRoutes(rList);
      setEnrolments(eList);
      setTrips(tList);
      setCrew(cList);
      setStaffProfiles(pList.filter((p) => p.is_active !== false));
      setIncidents(iList);
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load transport records.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [hasAccess, tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleTransport(enabled: boolean): Promise<void> {
    setSaving(true);
    try {
      const updated = await updateTransportSettings(tenantId, { isEnabled: enabled });
      setSettings(updated);
      toast.success(enabled ? 'Transport module enabled.' : 'Transport module disabled.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update transport settings.');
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
    canManageTransport,
    settings,
    vehicles,
    routes,
    enrolments,
    trips,
    crew,
    staffProfiles,
    incidents,
    loading,
    saving,
    error,
    load,
    toggleTransport,
  };
}

export type TransportWorkspaceState = ReturnType<typeof useTransportWorkspace>;
