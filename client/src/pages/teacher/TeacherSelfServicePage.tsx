import { useEffect, useState } from 'react';
import {
  CalendarOff,
  FileText,
  Receipt,
  Save,
  UserCircle2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  cancelLeaveRequest,
  getTeacherSelfProfile,
  listLeaveBalances,
  listLeaveRequests,
  listPayslips,
  listStaffDocuments,
  previewLeaveImpact,
  submitLeaveRequest,
  updateTeacherSelfProfile,
} from '@/lib/teacherPortalApi';
import type {
  StaffDocument,
  StaffLeaveBalance,
  StaffLeaveRequest,
  StaffPayslip,
  TeacherSelfProfile,
} from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

export default function TeacherSelfServicePage() {
  const { tenant, activeTeacherId } = useWorkspace();
  const { profile } = useAuth();

  const [selfProfile, setSelfProfile] = useState<TeacherSelfProfile | null>(null);
  const [balances, setBalances] = useState<StaffLeaveBalance[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<StaffLeaveRequest[]>([]);
  const [payslips, setPayslips] = useState<StaffPayslip[]>([]);
  const [documents, setDocuments] = useState<StaffDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [leaveType, setLeaveType] = useState('ANNUAL');
  const [fromDate, setFromDate] = useState(new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [impact, setImpact] = useState<{
    days: number;
    affectedLessonsCount: number;
    affectedDaysSummary: string[];
  }>({ days: 1, affectedLessonsCount: 0, affectedDaysSummary: [] });
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  const loadAll = async () => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [sp, bal, reqs, slips, docs] = await Promise.all([
        getTeacherSelfProfile(teacherId),
        listLeaveBalances(schoolId, teacherId),
        listLeaveRequests(schoolId, teacherId),
        listPayslips(schoolId, teacherId),
        listStaffDocuments(schoolId, teacherId),
      ]);
      setSelfProfile(sp);
      if (sp) {
        setPhone(sp.phone ?? '');
        setAddress(sp.residential_address ?? '');
        setEmergencyName(sp.emergency_contact_name ?? '');
        setEmergencyPhone(sp.emergency_contact_phone ?? '');
      }
      setBalances(bal);
      setLeaveRequests(reqs);
      setPayslips(slips);
      setDocuments(docs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, teacherId]);

  useEffect(() => {
    if (!schoolId || !teacherId || !fromDate || !toDate) return;
    let cancelled = false;
    previewLeaveImpact({
      schoolId,
      staffId: teacherId,
      fromDate,
      toDate,
    }).then((res) => {
      if (!cancelled) setImpact(res);
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, teacherId, fromDate, toDate]);

  const handleSaveProfile = async () => {
    if (!schoolId || !teacherId) return;
    setSavingProfile(true);
    try {
      await updateTeacherSelfProfile({
        schoolId,
        userId: teacherId,
        phone,
        residential_address: address,
        emergency_contact_name: emergencyName,
        emergency_contact_phone: emergencyPhone,
      });
      await loadAll();
      toast.success('Contact profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitLeave = async () => {
    if (!schoolId || !teacherId) return;
    setSubmittingLeave(true);
    try {
      await submitLeaveRequest({
        schoolId,
        staffId: teacherId,
        leaveType,
        fromDate,
        toDate,
        reason: leaveReason,
      });
      setLeaveReason('');
      await loadAll();
      toast.success('Leave request submitted with lesson impact summary');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit leave request');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleCancelLeave = async (requestId: string) => {
    if (!schoolId || !teacherId) return;
    try {
      await cancelLeaveRequest({ schoolId, staffId: teacherId, requestId });
      await loadAll();
      toast.success('Pending leave request cancelled');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel leave request');
    }
  };

  return (
    <TeacherWorkspaceShell
      title="Staff Profile, Leave & Payslips"
      description="Update your whitelisted personal contact details, apply for leave with automatic lesson-impact preview, and view your payslips and HR letters."
    >
      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading personal workspace…
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <UserCircle2 className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">Personal Contact Info</h2>
                </div>
                {selfProfile?.staff_number ? (
                  <span className="font-mono text-xs text-muted-foreground">
                    {selfProfile.staff_number}
                  </span>
                ) : null}
              </div>
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground">Staff Name</span>
                    <p className="font-medium text-foreground">{selfProfile?.full_name ?? 'Faculty'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Department · Title</span>
                    <p className="font-medium text-foreground">
                      {selfProfile?.department_name ?? 'Academics'} ·{' '}
                      {selfProfile?.job_title ?? 'Teacher'}
                    </p>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Phone Number</label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Residential Address</label>
                  <Input value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Emergency Contact</label>
                    <Input
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Emergency Phone</label>
                    <Input
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSaveProfile()}
                  disabled={savingProfile}
                >
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  {savingProfile ? 'Saving…' : 'Save contact details'}
                </Button>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <CalendarOff className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">Apply for Leave</h2>
              </div>

              {balances.length > 0 ? (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {balances.map((b) => (
                    <div key={b.id} className="rounded-lg border border-border bg-muted/20 p-2.5">
                      <p className="text-[11px] font-medium text-muted-foreground">{b.leave_type}</p>
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {Math.max(0, b.allocated_days - b.used_days)} / {b.allocated_days} d
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">Leave Type</label>
                    <Select value={leaveType} onValueChange={setLeaveType}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ANNUAL">Annual</SelectItem>
                        <SelectItem value="SICK">Sick</SelectItem>
                        <SelectItem value="COMPASSIONATE">Compassionate</SelectItem>
                        <SelectItem value="STUDY">Study / CPD</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">From</label>
                    <Input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-foreground">To</label>
                    <Input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="h-9 tabular-nums"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-foreground tabular-nums">
                  Impact Preview: <strong>{impact.days} school day(s)</strong>,{' '}
                  <strong>{impact.affectedLessonsCount} scheduled lesson(s)</strong> requiring cover.
                </div>

                <Textarea
                  rows={2}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Reason for absence and suggested handover instructions..."
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSubmitLeave()}
                  disabled={submittingLeave || !leaveReason.trim()}
                >
                  {submittingLeave ? 'Submitting…' : 'Submit leave request'}
                </Button>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-base font-semibold text-foreground">
                My Leave Requests ({leaveRequests.length})
              </h2>
            </div>
            {leaveRequests.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No leave requests submitted.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Dates</th>
                      <th className="px-4 py-2.5 text-right">Days</th>
                      <th className="px-4 py-2.5 text-right">Lessons Affected</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {leaveRequests.map((req) => (
                      <tr key={req.id}>
                        <td className="px-4 py-2.5 font-medium text-foreground">{req.leave_type}</td>
                        <td className="px-4 py-2.5 tabular-nums text-muted-foreground">
                          {req.from_date} → {req.to_date}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                          {req.days_requested}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                          {req.affected_lessons_count}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant="outline" className="text-[11px]">
                            {req.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {req.status === 'PENDING' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleCancelLeave(req.id)}
                              className="h-7 px-2 text-xs text-red-600"
                            >
                              <XCircle className="mr-1 h-3 w-3" />
                              Cancel
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card">
              <div className="flex items-center gap-2 border-b border-border px-5 py-4">
                <Receipt className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  My Payslips ({payslips.length})
                </h2>
              </div>
              {payslips.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No payslips issued yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Period</th>
                        <th className="px-4 py-2.5 text-right">Gross</th>
                        <th className="px-4 py-2.5 text-right">Deductions</th>
                        <th className="px-4 py-2.5 text-right">Net Pay</th>
                        <th className="px-4 py-2.5">Account</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {payslips.map((ps) => (
                        <tr key={ps.id}>
                          <td className="px-4 py-2.5 font-medium text-foreground">
                            {ps.period_label}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                            {ps.currency} {ps.gross_pay.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                            {ps.currency} {ps.deductions.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-foreground">
                            {ps.currency} {ps.net_pay.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                            {ps.masked_account}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card">
              <div className="flex items-center gap-2 border-b border-border px-5 py-4">
                <FileText className="h-4 w-4 text-primary" />
                <h2 className="text-base font-semibold text-foreground">
                  HR Documents &amp; Credentials ({documents.length})
                </h2>
              </div>
              {documents.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No HR documents uploaded yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <p className="text-sm font-medium text-foreground">{doc.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {doc.category}
                          {doc.reference_masked ? ` · Ref ${doc.reference_masked}` : ''}
                        </p>
                      </div>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {doc.issued_date ?? 'On file'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </TeacherWorkspaceShell>
  );
}
