import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useWorkspace } from '@/contexts/WorkspaceContext';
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
  TransportSettings,
  Vehicle,
  Route,
  TransportEnrolment,
  TransportTrip,
  TransportCrew,
  TransportIncident,
} from '@/types/types';

export function useTransportWorkspace() {
  const { tenant, isAdmin, isPlatformAdmin, can, canManageTenantModule } = useWorkspace();
  const tenantId = tenant?.id || 'tenant-1';
  const hasAccess = can('transport') || isAdmin || isPlatformAdmin;
  const canManageTransport = canManageTenantModule('transport') || isAdmin || isPlatformAdmin;

  const [settings, setSettings] = useState<TransportSettings | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [enrolments, setEnrolments] = useState<TransportEnrolment[]>([]);
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [crew, setCrew] = useState<TransportCrew[]>([]);
  const [incidents, setIncidents] = useState<TransportIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<boolean> => {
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
        setIncidents([]);
        setLoading(false);
        return true;
      }

      const [vList, rList, eList, tList, cList, iList] = await Promise.all([
        listTransportVehicles(tenantId),
        listTransportRoutes(tenantId),
        listTransportEnrolments(tenantId),
        listTransportTrips(tenantId),
        listTransportCrew(tenantId),
        listTransportIncidents(tenantId),
      ]);

      setVehicles(vList);
      setRoutes(rList);
      setEnrolments(eList);
      setTrips(tList);
      setCrew(cList);
      setIncidents(iList);
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load transport records.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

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
    incidents,
    loading,
    saving,
    error,
    load,
    toggleTransport,
  };
}

export type TransportWorkspaceState = ReturnType<typeof useTransportWorkspace>;
