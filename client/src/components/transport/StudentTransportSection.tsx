import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bus, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/common/StatusBadge';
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
import { Switch } from '@/components/ui/switch';
import {
  createAuthorizedPerson,
  deleteAuthorizedPerson,
  getStudentTransportHistory,
} from '@/lib/transportApi';
import type { TransportAuthorizedPerson, TransportEnrolment } from '@/types/types';

interface StudentTransportSectionProps {
  studentId: string;
  studentName: string;
  tenantId: string;
  canManage: boolean;
}

export function StudentTransportSection({
  studentId,
  studentName,
  tenantId,
  canManage,
}: StudentTransportSectionProps) {
  const [activeEnrolment, setActiveEnrolment] = useState<TransportEnrolment | null>(null);
  const [history, setHistory] = useState<TransportEnrolment[]>([]);
  const [authorizedPersons, setAuthorizedPersons] = useState<TransportAuthorizedPerson[]>([]);
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('Mother');
  const [idNumber, setIdNumber] = useState('');
  const [phone, setPhone] = useState('+2547');
  const [isPrimary, setIsPrimary] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadTransport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getStudentTransportHistory(studentId, tenantId);
      setActiveEnrolment(res.activeEnrolment);
      setHistory(res.history);
      setAuthorizedPersons(res.authorizedPersons);
    } catch {
      // ignore if module inactive
    } finally {
      setLoading(false);
    }
  }, [studentId, tenantId]);

  useEffect(() => {
    void loadTransport();
  }, [loadTransport]);

  async function handleAddAuthorized(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !idNumber.trim() || !phone.trim()) {
      toast.error('Name, ID number, and phone are required.');
      return;
    }
    setSaving(true);
    try {
      await createAuthorizedPerson(
        studentId,
        {
          fullName: fullName.trim(),
          relationship: relationship.trim() || 'Guardian',
          idNumber: idNumber.trim(),
          phone: phone.trim(),
          isPrimary,
        },
        tenantId
      );
      toast.success('Authorized pickup person added.');
      setDialogOpen(false);
      setFullName('');
      setIdNumber('');
      setPhone('+2547');
      setIsPrimary(false);
      await loadTransport();
    } catch {
      toast.error('Could not save authorized pickup person.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveAuthorized(id: string) {
    try {
      await deleteAuthorizedPerson(studentId, id, tenantId);
      toast.success('Authorized pickup person removed.');
      await loadTransport();
    } catch {
      toast.error('Failed to remove authorized person.');
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bus className="h-4 w-4 text-primary" />
            Transport &amp; Safeguarding
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Assigned school bus route, stop schedule, and authorized afternoon pickup guardians.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/transport/enrolments">Manage enrolments</Link>
          </Button>
          {canManage ? (
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add pickup person
            </Button>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading transport details...</p>
        ) : (
          <>
            {activeEnrolment ? (
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    {activeEnrolment.routeName}
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Stop: <span className="font-medium text-foreground">{activeEnrolment.stopName}</span> ·
                    Enrolled {activeEnrolment.enrolmentDate}
                  </p>
                </div>
                <StatusBadge
                  label={activeEnrolment.status.replace('_', ' ')}
                  tone={activeEnrolment.status === 'ACTIVE' ? 'positive' : 'caution'}
                />
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                {studentName} is not currently enrolled in a school transport route.
              </p>
            )}

            <div className="space-y-2.5">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Authorized Pickup Persons ({authorizedPersons.length})
              </h4>
              {authorizedPersons.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No authorized pickup persons registered for afternoon alighting verification.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {authorizedPersons.map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card p-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {person.fullName} ({person.relationship})
                          {person.isPrimary ? ' · Primary' : ''}
                        </p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          ID {person.idNumber} · {person.phone}
                        </p>
                      </div>
                      {canManage ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${person.fullName}`}
                          className="h-8 w-8 text-destructive"
                          onClick={() => void handleRemoveAuthorized(person.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {history.length > 1 ? (
              <div className="space-y-1.5 border-t border-border pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Past Transport History
                </p>
                {history
                  .filter((h) => h.id !== activeEnrolment?.id)
                  .map((h) => (
                    <p key={h.id} className="text-xs tabular-nums text-muted-foreground">
                      {h.routeName} · {h.stopName} ({h.enrolmentDate}
                      {h.endDate ? ` → ${h.endDate}` : ''}) · {h.status}
                    </p>
                  ))}
              </div>
            ) : null}
          </>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Authorized Pickup Person</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddAuthorized} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="auth-name">Full Name</Label>
              <Input
                id="auth-name"
                placeholder="e.g. Sarah Kamau"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="auth-rel">Relationship</Label>
                <Input
                  id="auth-rel"
                  placeholder="Mother / Uncle / Nanny"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auth-id">National ID / Passport</Label>
                <Input
                  id="auth-id"
                  placeholder="28192831"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auth-phone">Phone Number</Label>
              <Input
                id="auth-phone"
                placeholder="+254722112233"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <Label htmlFor="auth-primary">Primary Pickup Contact</Label>
              <Switch id="auth-primary" checked={isPrimary} onCheckedChange={setIsPrimary} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Person'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
