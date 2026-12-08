import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { TransportWorkspaceShell } from '@/components/transport/TransportWorkspaceShell';
import { useTransportWorkspace } from '@/components/transport/useTransportWorkspace';
import { StatusBadge, type BadgeTone } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  createVehicle,
  createVehicleDocument,
  deleteTransportCrew,
  deleteVehicle,
  deleteVehicleDocument,
  getDocumentStatus,
  listVehicleDocuments,
  updateTransportCrew,
  updateVehicle,
  upsertStaffTransportCrew,
} from '@/lib/transportApi';
import type {
  CrewRole,
  CrewStatus,
  TransportCrew,
  Vehicle,
  VehicleComplianceStatus,
  VehicleDocType,
  VehicleDocument,
  VehicleStatus,
  VehicleType,
} from '@/types/types';

const COMPLIANCE_TONE: Record<VehicleComplianceStatus | 'VALID', BadgeTone> = {
  COMPLIANT: 'positive',
  VALID: 'positive',
  EXPIRING_SOON: 'caution',
  EXPIRED: 'critical',
};

const VEHICLE_STATUS_TONE: Record<VehicleStatus, BadgeTone> = {
  ACTIVE: 'positive',
  UNDER_MAINTENANCE: 'caution',
  RETIRED: 'neutral',
};

const CREW_STATUS_TONE: Record<CrewStatus, BadgeTone> = {
  ACTIVE: 'positive',
  SUSPENDED: 'caution',
  EXPIRED: 'critical',
};

function ExpiryText({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">—</span>;
  const st = getDocumentStatus(date);
  return (
    <span
      className={`tabular-nums ${
        st === 'EXPIRED'
          ? 'font-medium text-destructive'
          : st === 'EXPIRING_SOON'
          ? 'font-medium text-amber-600 dark:text-amber-400'
          : 'text-muted-foreground'
      }`}
    >
      {date}
    </span>
  );
}

export default function TransportVehiclesPage() {
  const workspace = useTransportWorkspace();
  const {
    tenantId,
    vehicles,
    crew,
    staffProfiles,
    scopedBranches,
    branchId,
    branchName,
    canManageTransport,
    load,
  } = workspace;

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [complianceFilter, setComplianceFilter] = useState<'ALL' | VehicleComplianceStatus>('ALL');
  const [fleetView, setFleetView] = useState<'list' | 'cards'>('list');

  const [documents, setDocuments] = useState<VehicleDocument[]>([]);
  const [loadingSub, setLoadingSub] = useState(false);

  // Vehicle Dialog State
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [vehReg, setVehReg] = useState('');
  const [vehType, setVehType] = useState<VehicleType>('BUS');
  const [vehCapacity, setVehCapacity] = useState(33);
  const [vehBranchId, setVehBranchId] = useState('');
  const [vehStatus, setVehStatus] = useState<VehicleStatus>('ACTIVE');
  const [vehGps, setVehGps] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Document Dialog State
  const [docDialogOpen, setDocDialogOpen] = useState(false);
  const [docType, setDocType] = useState<VehicleDocType>('INSPECTION');
  const [docNumber, setDocNumber] = useState('');
  const [docIssuer, setDocIssuer] = useState('NTSA');
  const [docExpiry, setDocExpiry] = useState('');
  const [docNotes, setDocNotes] = useState('');

  // Staff Crew Assignment Dialog State
  const [crewDialogOpen, setCrewDialogOpen] = useState(false);
  const [editingCrew, setEditingCrew] = useState<TransportCrew | null>(null);
  const [crewStaffId, setCrewStaffId] = useState('');
  const [crewPhone, setCrewPhone] = useState('');
  const [crewRole, setCrewRole] = useState<CrewRole>('DRIVER');
  const [crewBranchId, setCrewBranchId] = useState('');
  const [crewStatus, setCrewStatus] = useState<CrewStatus>('ACTIVE');
  const [crewLicenceNo, setCrewLicenceNo] = useState('');
  const [crewLicenceClass, setCrewLicenceClass] = useState('BCE');
  const [crewLicenceExpiry, setCrewLicenceExpiry] = useState('');
  const [crewPsvBadgeNo, setCrewPsvBadgeNo] = useState('');
  const [crewPsvExpiry, setCrewPsvExpiry] = useState('');

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (branchId && v.branch_id && v.branch_id !== branchId) return false;
      if (complianceFilter !== 'ALL' && v.complianceStatus !== complianceFilter) return false;
      if (q && !v.registrationNumber.toLowerCase().includes(q) && !v.type.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [vehicles, branchId, complianceFilter, searchQuery]);

  const filteredCrew = useMemo(() => {
    return crew.filter((c) => !branchId || !c.branch_id || c.branch_id === branchId);
  }, [crew, branchId]);

  useEffect(() => {
    if (filteredVehicles.length === 0) {
      setSelectedVehicleId('');
      return;
    }
    if (!filteredVehicles.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(filteredVehicles[0].id);
    }
  }, [filteredVehicles, selectedVehicleId]);

  const loadSubData = useCallback(
    async (vehId: string) => {
      if (!vehId) return;
      setLoadingSub(true);
      try {
        const dList = await listVehicleDocuments(vehId, tenantId);
        setDocuments(dList);
      } catch {
        toast.error('Could not load vehicle compliance documents.');
      } finally {
        setLoadingSub(false);
      }
    },
    [tenantId]
  );

  useEffect(() => {
    if (selectedVehicleId) {
      void loadSubData(selectedVehicleId);
    } else {
      setDocuments([]);
    }
  }, [selectedVehicleId, loadSubData]);

  const selectedVehicle = filteredVehicles.find((v) => v.id === selectedVehicleId) ?? null;

  function openNewVehicleDialog() {
    setEditingVehicle(null);
    setVehReg('');
    setVehType('BUS');
    setVehCapacity(33);
    setVehBranchId(branchId || scopedBranches[0]?.id || '');
    setVehStatus('ACTIVE');
    setVehGps('');
    setVehicleDialogOpen(true);
  }

  function openEditVehicleDialog(veh: Vehicle) {
    setEditingVehicle(veh);
    setVehReg(veh.registrationNumber);
    setVehType(veh.type);
    setVehCapacity(veh.capacity);
    setVehBranchId(veh.branch_id || '');
    setVehStatus(veh.status);
    setVehGps(veh.gpsDeviceId || '');
    setVehicleDialogOpen(true);
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!vehReg.trim()) {
      toast.error('Registration number is required.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingVehicle) {
        await updateVehicle(tenantId, editingVehicle.id, {
          registrationNumber: vehReg.trim(),
          type: vehType,
          capacity: Number(vehCapacity),
          branch_id: vehBranchId || null,
          status: vehStatus,
          gpsDeviceId: vehGps.trim() || null,
        });
        toast.success('Vehicle updated.');
      } else {
        const created = await createVehicle(tenantId, {
          registrationNumber: vehReg.trim(),
          type: vehType,
          capacity: Number(vehCapacity),
          branch_id: vehBranchId || null,
          status: vehStatus,
          gpsDeviceId: vehGps.trim() || null,
          complianceStatus: 'COMPLIANT',
        });
        setSelectedVehicleId(created.id);
        toast.success('Vehicle added to school fleet.');
      }
      setVehicleDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save vehicle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteVehicle(veh: Vehicle) {
    setSubmitting(true);
    try {
      await deleteVehicle(tenantId, veh.id);
      toast.success(`Removed ${veh.registrationNumber} from fleet.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete vehicle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedVehicle || !docNumber.trim() || !docExpiry) return;
    setSubmitting(true);
    try {
      await createVehicleDocument(
        selectedVehicle.id,
        {
          type: docType,
          documentNumber: docNumber.trim(),
          issuer: docIssuer.trim() || 'NTSA',
          expiryDate: docExpiry,
          notes: docNotes.trim() || null,
          fileUrl: null,
        },
        tenantId
      );
      setDocDialogOpen(false);
      setDocNumber('');
      setDocNotes('');
      toast.success('Compliance document logged.');
      await Promise.all([loadSubData(selectedVehicle.id), load()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add document.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDocument(docId: string) {
    if (!selectedVehicle) return;
    try {
      await deleteVehicleDocument(selectedVehicle.id, docId, tenantId);
      toast.success('Document removed.');
      await Promise.all([loadSubData(selectedVehicle.id), load()]);
    } catch {
      toast.error('Failed to remove document.');
    }
  }

  function openAssignStaffCrewDialog() {
    setEditingCrew(null);
    setCrewStaffId(staffProfiles[0]?.id ?? '');
    setCrewPhone('+2547');
    setCrewRole('DRIVER');
    setCrewBranchId(branchId || scopedBranches[0]?.id || '');
    setCrewStatus('ACTIVE');
    setCrewLicenceNo('');
    setCrewLicenceClass('BCE');
    setCrewLicenceExpiry('');
    setCrewPsvBadgeNo('');
    setCrewPsvExpiry('');
    setCrewDialogOpen(true);
  }

  function openEditCrewDialog(member: TransportCrew) {
    setEditingCrew(member);
    setCrewStaffId(member.staffId || '');
    setCrewPhone(member.phone);
    setCrewRole(member.role);
    setCrewBranchId(member.branch_id || '');
    setCrewStatus(member.status);
    setCrewLicenceNo(member.licenceNo || '');
    setCrewLicenceClass(member.licenceClass || 'BCE');
    setCrewLicenceExpiry(member.licenceExpiry || '');
    setCrewPsvBadgeNo(member.psvBadgeNo || '');
    setCrewPsvExpiry(member.psvExpiry || '');
    setCrewDialogOpen(true);
  }

  async function handleSaveCrew(e: React.FormEvent) {
    e.preventDefault();
    const staff = staffProfiles.find((s) => s.id === crewStaffId);
    if (!editingCrew && !staff) {
      toast.error('Select a staff member from Staff Accounts.');
      return;
    }
    setSubmitting(true);
    try {
      const resolvedName = staff
        ? `${staff.first_name} ${staff.last_name}`.trim()
        : editingCrew?.name || 'Transport Staff';

      const payload = {
        branch_id: crewBranchId || null,
        staffId: staff ? staff.id : editingCrew?.staffId ?? null,
        name: resolvedName,
        phone: crewPhone.trim(),
        role: crewRole,
        licenceNo: crewLicenceNo.trim() || null,
        licenceClass: crewLicenceClass.trim() || null,
        licenceExpiry: crewLicenceExpiry || null,
        psvBadgeNo: crewPsvBadgeNo.trim() || null,
        psvExpiry: crewPsvExpiry || null,
        goodConductExpiry: editingCrew?.goodConductExpiry ?? null,
        status: crewStatus,
      };

      if (editingCrew) {
        await updateTransportCrew(tenantId, editingCrew.id, payload);
        toast.success('Transport staff credentials updated.');
      } else if (staff) {
        await upsertStaffTransportCrew(tenantId, {
          ...payload,
          staffId: staff.id,
        });
        toast.success(`${resolvedName} assigned to transport crew.`);
      }
      setCrewDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save crew assignment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveCrew(member: TransportCrew) {
    setSubmitting(true);
    try {
      await deleteTransportCrew(tenantId, member.id);
      toast.success(`${member.name} removed from transport assignments.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove crew assignment.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TransportWorkspaceShell
      workspace={workspace}
      title="School Fleet &amp; Crew Licensing"
      description="Manage school buses, NTSA inspection/insurance validity, and staff drivers or attendants assigned from Staff Accounts."
      actions={
        canManageTransport ? (
          <Button onClick={openNewVehicleDialog} className="whitespace-nowrap shrink-0">
            <Plus className="mr-1.5 h-4 w-4" /> Add Vehicle
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search vehicles"
            placeholder="Search plate or type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'COMPLIANT', 'EXPIRING_SOON', 'EXPIRED'] as const).map((status) => (
              <Button
                key={status}
                type="button"
                size="sm"
                variant={complianceFilter === status ? 'default' : 'outline'}
                onClick={() => setComplianceFilter(status)}
                className="whitespace-nowrap shrink-0"
              >
                {status === 'ALL' ? 'All Compliance' : status.replace('_', ' ')}
              </Button>
            ))}
          </div>
          <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={fleetView === 'list' ? 'secondary' : 'ghost'}
              onClick={() => setFleetView('list')}
              aria-label="List view"
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <List className="mr-1 h-3.5 w-3.5" /> List
            </Button>
            <Button
              type="button"
              size="sm"
              variant={fleetView === 'cards' ? 'secondary' : 'ghost'}
              onClick={() => setFleetView('cards')}
              aria-label="Card view"
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5" /> Cards
            </Button>
          </div>
        </div>
      </div>

      {/* Fleet Register: Table List View or Cards */}
      <Card>
        <CardHeader className="border-b border-border pb-3">
          <CardTitle className="text-base">Fleet Register ({filteredVehicles.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filteredVehicles.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No vehicles match your current filter.
            </div>
          ) : fleetView === 'list' ? (
            <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Plate</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Type</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Branch</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Seats</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">GPS Tracker</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Compliance</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                    {canManageTransport ? (
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {filteredVehicles.map((veh) => {
                    const active = veh.id === selectedVehicleId;
                    return (
                      <tr
                        key={veh.id}
                        onClick={() => setSelectedVehicleId(veh.id)}
                        className={`cursor-pointer border-b border-border/60 last:border-0 transition-colors ${
                          active ? 'bg-primary/5' : 'hover:bg-muted/40'
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-foreground">
                          {veh.registrationNumber}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{veh.type}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {branchName(veh.branch_id)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-foreground">
                          {veh.capacity}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {veh.gpsDeviceId || 'Not fitted'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge
                            label={veh.complianceStatus.replace('_', ' ')}
                            tone={COMPLIANCE_TONE[veh.complianceStatus]}
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge
                            label={veh.status.replace('_', ' ')}
                            tone={VEHICLE_STATUS_TONE[veh.status]}
                          />
                        </td>
                        {canManageTransport ? (
                          <td
                            className="whitespace-nowrap px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditVehicleDialog(veh)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                disabled={submitting}
                                onClick={() => void handleDeleteVehicle(veh)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredVehicles.map((veh) => {
                const active = veh.id === selectedVehicleId;
                return (
                  <button
                    key={veh.id}
                    type="button"
                    onClick={() => setSelectedVehicleId(veh.id)}
                    className={`rounded-lg border p-4 text-left transition-colors ${
                      active
                        ? 'border-primary bg-primary/5 shadow-xs'
                        : 'border-border bg-card hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {veh.type} · {branchName(veh.branch_id)}
                        </p>
                        <h4 className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                          {veh.registrationNumber}
                        </h4>
                      </div>
                      <StatusBadge
                        label={veh.complianceStatus.replace('_', ' ')}
                        tone={COMPLIANCE_TONE[veh.complianceStatus]}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="tabular-nums">{veh.capacity} seats</span>
                      <StatusBadge
                        label={veh.status.replace('_', ' ')}
                        tone={VEHICLE_STATUS_TONE[veh.status]}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Vehicle Compliance Documents */}
      {selectedVehicle ? (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    Selected Vehicle: {selectedVehicle.registrationNumber} · {selectedVehicle.type}
                  </h3>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Capacity {selectedVehicle.capacity} seats · GPS{' '}
                    {selectedVehicle.gpsDeviceId || 'Not fitted'} ·{' '}
                    {branchName(selectedVehicle.branch_id)}
                  </p>
                </div>
              </div>
              {canManageTransport ? (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditVehicleDialog(selectedVehicle)}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive hover:bg-destructive/10"
                    disabled={submitting}
                    onClick={() => void handleDeleteVehicle(selectedVehicle)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Compliance Documents List Table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div>
                <CardTitle className="text-base">Compliance Documents &amp; NTSA Inspections</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Expiry status automatically controls dispatch readiness for this vehicle.
                </p>
              </div>
              {canManageTransport ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDocType('INSPECTION');
                    setDocNumber('');
                    setDocIssuer('NTSA');
                    setDocExpiry(new Date().toISOString().slice(0, 10));
                    setDocNotes('');
                    setDocDialogOpen(true);
                  }}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Document
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="p-0">
              {loadingSub ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Loading documents...
                </div>
              ) : documents.length === 0 ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  No compliance documents recorded for {selectedVehicle.registrationNumber}.
                </div>
              ) : (
                <div className="w-full max-w-full overflow-x-auto bg-card">
                  <table className="w-full min-w-max text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Document Type</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Certificate No.</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Issuer</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Expiry Date</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        {canManageTransport ? (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {documents.map((doc) => {
                        const docStatus = getDocumentStatus(doc.expiryDate);
                        return (
                          <tr
                            key={doc.id}
                            className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                              {doc.type.replace('_', ' ')}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                              {doc.documentNumber}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                              {doc.issuer}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                              {doc.expiryDate}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge
                                label={docStatus.replace('_', ' ')}
                                tone={COMPLIANCE_TONE[docStatus]}
                              />
                            </td>
                            {canManageTransport ? (
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Delete ${doc.documentNumber}`}
                                  className="h-8 w-8 text-destructive"
                                  onClick={() => void handleDeleteDocument(doc.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </td>
                            ) : null}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Staff Drivers & Attendants Licensing Roster (linked to Staff Accounts) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCheck className="h-4 w-4 text-primary" />
              Assigned Staff Drivers &amp; Attendants ({filteredCrew.length})
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Drivers and bus attendants are managed as school staff in Staff &amp; Users and verified here with DL &amp; PSV credentials.
            </p>
          </div>
          {canManageTransport ? (
            <Button
              size="sm"
              variant="outline"
              onClick={openAssignStaffCrewDialog}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Assign Staff Crew
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="p-0">
          {filteredCrew.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No staff assigned as drivers or attendants yet.
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Staff Member</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Role</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Phone</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">DL No. / Expiry</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">PSV Badge / Expiry</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                    {canManageTransport ? (
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Actions</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {filteredCrew.map((member) => {
                    const linkedProfile = member.staffId
                      ? staffProfiles.find((s) => s.id === member.staffId)
                      : null;
                    return (
                      <tr
                        key={member.id}
                        className="border-b border-border/60 last:border-0 hover:bg-muted/30"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">{member.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {linkedProfile ? linkedProfile.email : branchName(member.branch_id)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wider text-primary">
                          {member.role}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                          {member.phone || '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs">
                          <div className="font-medium text-foreground">
                            {member.licenceNo || '—'}{' '}
                            {member.licenceClass ? `(${member.licenceClass})` : ''}
                          </div>
                          <div>
                            Exp: <ExpiryText date={member.licenceExpiry} />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs">
                          <div className="font-medium text-foreground">{member.psvBadgeNo || '—'}</div>
                          <div>
                            Exp: <ExpiryText date={member.psvExpiry} />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge
                            label={member.status}
                            tone={CREW_STATUS_TONE[member.status]}
                          />
                        </td>
                        {canManageTransport ? (
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Edit ${member.name}`}
                                onClick={() => openEditCrewDialog(member)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Remove ${member.name}`}
                                className="text-destructive"
                                disabled={submitting}
                                onClick={() => void handleRemoveCrew(member)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Vehicle Dialog */}
      <Dialog open={vehicleDialogOpen} onOpenChange={setVehicleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingVehicle ? 'Edit Vehicle' : 'Add Fleet Vehicle'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveVehicle} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="veh-reg">Registration Plate</Label>
                <Input
                  id="veh-reg"
                  placeholder="KDG 421B"
                  value={vehReg}
                  onChange={(e) => setVehReg(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-type">Vehicle Type</Label>
                <Select value={vehType} onValueChange={(v) => setVehType(v as VehicleType)}>
                  <SelectTrigger id="veh-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BUS">School Bus</SelectItem>
                    <SelectItem value="MINIBUS">Minibus (Matatu/Coaster)</SelectItem>
                    <SelectItem value="VAN">Van</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="veh-cap">Seating Capacity</Label>
                <Input
                  id="veh-cap"
                  type="number"
                  min={1}
                  max={100}
                  value={vehCapacity}
                  onChange={(e) => setVehCapacity(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-status">Operational Status</Label>
                <Select value={vehStatus} onValueChange={(v) => setVehStatus(v as VehicleStatus)}>
                  <SelectTrigger id="veh-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="UNDER_MAINTENANCE">Under Maintenance</SelectItem>
                    <SelectItem value="RETIRED">Retired</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="veh-branch">Assigned Branch</Label>
                <Select
                  value={vehBranchId || 'none'}
                  onValueChange={(v) => setVehBranchId(v === 'none' ? '' : v)}
                >
                  <SelectTrigger id="veh-branch">
                    <SelectValue placeholder="All / Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">School-wide</SelectItem>
                    {scopedBranches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-gps">GPS Tracker ID (Optional)</Label>
                <Input
                  id="veh-gps"
                  placeholder="GPS-TRK-104"
                  value={vehGps}
                  onChange={(e) => setVehGps(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVehicleDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : editingVehicle ? 'Update Vehicle' : 'Add Vehicle'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Document Dialog */}
      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Compliance Document</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddDocument} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="doc-type">Document Type</Label>
                <Select value={docType} onValueChange={(v) => setDocType(v as VehicleDocType)}>
                  <SelectTrigger id="doc-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INSPECTION">NTSA Inspection</SelectItem>
                    <SelectItem value="INSURANCE">PSV Comprehensive Insurance</SelectItem>
                    <SelectItem value="LICENCE">TLB / PSV Licence</SelectItem>
                    <SelectItem value="SPEED_GOVERNOR">Speed Governor Calibration</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-num">Certificate / Policy No.</Label>
                <Input
                  id="doc-num"
                  placeholder="NTSA-88412"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="doc-issuer">Issuing Authority / Insurer</Label>
                <Input
                  id="doc-issuer"
                  value={docIssuer}
                  onChange={(e) => setDocIssuer(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-expiry">Expiry Date</Label>
                <Input
                  id="doc-expiry"
                  type="date"
                  value={docExpiry}
                  onChange={(e) => setDocExpiry(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-notes">Notes (Optional)</Label>
              <Input
                id="doc-notes"
                placeholder="Annual NTSA Inspection"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDocDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Save Document
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Staff Crew Dialog */}
      <Dialog open={crewDialogOpen} onOpenChange={setCrewDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCrew ? `Edit Transport Staff (${editingCrew.name})` : 'Assign Staff to Transport Crew'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCrew} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="crew-staff">Staff Member (from Staff &amp; Users)</Label>
              <Select
                value={crewStaffId || 'none'}
                onValueChange={(v) => setCrewStaffId(v === 'none' ? '' : v)}
              >
                <SelectTrigger id="crew-staff">
                  <SelectValue placeholder="Choose staff member" />
                </SelectTrigger>
                <SelectContent>
                  {editingCrew && !crewStaffId ? (
                    <SelectItem value="none">{editingCrew.name} (Unlinked)</SelectItem>
                  ) : null}
                  {staffProfiles.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      {staff.first_name} {staff.last_name} ({staff.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="crew-role">Transport Role</Label>
                <Select value={crewRole} onValueChange={(v) => setCrewRole(v as CrewRole)}>
                  <SelectTrigger id="crew-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRIVER">Driver</SelectItem>
                    <SelectItem value="ATTENDANT">Bus Attendant</SelectItem>
                    <SelectItem value="CONDUCTOR">Conductor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="crew-phone">Phone Number</Label>
                <Input
                  id="crew-phone"
                  placeholder="+254712345678"
                  value={crewPhone}
                  onChange={(e) => setCrewPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="crew-status">Crew Status</Label>
                <Select value={crewStatus} onValueChange={(v) => setCrewStatus(v as CrewStatus)}>
                  <SelectTrigger id="crew-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="SUSPENDED">Suspended</SelectItem>
                    <SelectItem value="EXPIRED">Expired Licence</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="crew-dl">Driving Licence No.</Label>
                <Input
                  id="crew-dl"
                  placeholder="DL-998231"
                  value={crewLicenceNo}
                  onChange={(e) => setCrewLicenceNo(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="crew-class">Class</Label>
                <Input
                  id="crew-class"
                  placeholder="BCE"
                  value={crewLicenceClass}
                  onChange={(e) => setCrewLicenceClass(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="crew-dl-exp">DL Expiry</Label>
                <Input
                  id="crew-dl-exp"
                  type="date"
                  value={crewLicenceExpiry}
                  onChange={(e) => setCrewLicenceExpiry(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="crew-psv">PSV Badge No.</Label>
                <Input
                  id="crew-psv"
                  placeholder="PSV-8821"
                  value={crewPsvBadgeNo}
                  onChange={(e) => setCrewPsvBadgeNo(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="crew-psv-exp">PSV Expiry</Label>
                <Input
                  id="crew-psv-exp"
                  type="date"
                  value={crewPsvExpiry}
                  onChange={(e) => setCrewPsvExpiry(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCrewDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Assignment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TransportWorkspaceShell>
  );
}
