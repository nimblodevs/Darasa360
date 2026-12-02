import { useState } from 'react';
import { Building2, Loader2, MapPin, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { createBranch, logAudit } from '@/lib/api';
import { BRANCH_ADMIN_TITLES, CURRENCIES, TIMEZONES } from '@/lib/school-profile';

interface AddBranchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId: string | null;
  schoolName: string;
  onBeforeCreate?: () => Promise<void>;
  onCreated?: () => Promise<void>;
}

interface BranchFormState {
  name: string;
  code: string;
  timezone: string;
  currency: string;
  county: string;
  subCounty: string;
  ward: string;
  area: string;
  latitude: string;
  longitude: string;
  nearestLandmark: string;
  branchAdminTitle: string;
  branchAdminName: string;
  branchAdminEmail: string;
  branchAdminMobile: string;
  branchAdminAlternativeMobile: string;
}

const INITIAL_FORM: BranchFormState = {
  name: '',
  code: '',
  timezone: 'Africa/Nairobi',
  currency: 'KES',
  county: '',
  subCounty: '',
  ward: '',
  area: '',
  latitude: '',
  longitude: '',
  nearestLandmark: '',
  branchAdminTitle: '',
  branchAdminName: '',
  branchAdminEmail: '',
  branchAdminMobile: '',
  branchAdminAlternativeMobile: '',
};

export function AddBranchDialog({
  open,
  onOpenChange,
  tenantId,
  schoolName,
  onBeforeCreate,
  onCreated,
}: AddBranchDialogProps) {
  const [form, setForm] = useState<BranchFormState>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  function update<K extends keyof BranchFormState>(field: K, value: BranchFormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setForm(INITIAL_FORM);
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit() {
    if (!tenantId) {
      toast.error('Select a school before adding a branch.');
      return;
    }
    const name = form.name.trim();
    const county = form.county.trim();
    const subCounty = form.subCounty.trim();
    const ward = form.ward.trim();
    const area = form.area.trim();
    const nearestLandmark = form.nearestLandmark.trim();
    const branchAdminName = form.branchAdminName.trim();
    const branchAdminEmail = form.branchAdminEmail.trim().toLowerCase();
    const branchAdminMobile = form.branchAdminMobile.trim();

    if (!name) {
      toast.error('Branch name is required.');
      return;
    }
    if (!county || !subCounty || !ward || !area || !nearestLandmark) {
      toast.error('Enter the branch county, sub county, ward, area, and nearest landmark.');
      return;
    }
    if (!branchAdminName || !branchAdminEmail || !branchAdminMobile) {
      toast.error('Enter the branch administrator name, email, and mobile number.');
      return;
    }

    const derivedCode =
      form.code.trim().toUpperCase() ||
      `BR-${name
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4)
        .padEnd(2, 'X')}`;

    const currency = form.currency.trim().toUpperCase() || 'KES';
    if (!/^[A-Z]{3}$/.test(currency)) {
      toast.error('Currency must be a three-letter ISO code.');
      return;
    }

    const address: Record<string, string> = {
      city: county,
      line1: nearestLandmark,
      county,
      subCounty,
      ward,
      area,
      latitude: form.latitude.trim(),
      longitude: form.longitude.trim(),
      nearestLandmark,
      branchAdminTitle: form.branchAdminTitle,
      branchAdminName,
      branchAdminEmail,
      branchAdminMobile,
      branchAdminAlternativeMobile: form.branchAdminAlternativeMobile.trim(),
    };

    const branchId = crypto.randomUUID();
    setSaving(true);
    try {
      if (onBeforeCreate) {
        await onBeforeCreate();
      }
      await createBranch({
        id: branchId,
        tenant_id: tenantId,
        name,
        code: derivedCode,
        timezone: form.timezone.trim() || 'Africa/Nairobi',
        currency,
        address,
        is_active: true,
      });
      await logAudit({
        branch_id: branchId,
        action: 'CREATE',
        entity_type: 'Branch',
        entity_id: branchId,
        new_values: { name, code: derivedCode, currency, county },
      });
      toast.success(`${name} added to ${schoolName}.`);
      setForm(INITIAL_FORM);
      onOpenChange(false);
      if (onCreated) {
        await onCreated();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not add the branch.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Add branch to {schoolName}
          </DialogTitle>
          <DialogDescription>
            Register an additional campus with its geographic location and branch administrator.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="add-branch-name">Branch name</Label>
              <Input
                id="add-branch-name"
                className="px-3"
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="Karen Campus"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-branch-code">Branch code (optional)</Label>
              <Input
                id="add-branch-code"
                className="px-3 uppercase"
                value={form.code}
                onChange={(e) => update('code', e.target.value.toUpperCase())}
                placeholder="BR-KRN"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-tz">Timezone</Label>
                <Select value={form.timezone} onValueChange={(v) => update('timezone', v)}>
                  <SelectTrigger id="add-branch-tz" className="h-9 px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONES.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-currency">Currency</Label>
                <Select value={form.currency} onValueChange={(v) => update('currency', v)}>
                  <SelectTrigger id="add-branch-currency" className="h-9 px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((cur) => (
                      <SelectItem key={cur} value={cur}>
                        {cur}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              Location details
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-county">County</Label>
                <Input
                  id="add-branch-county"
                  className="px-3"
                  value={form.county}
                  onChange={(e) => update('county', e.target.value)}
                  placeholder="Nairobi"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-subcounty">Sub county</Label>
                <Input
                  id="add-branch-subcounty"
                  className="px-3"
                  value={form.subCounty}
                  onChange={(e) => update('subCounty', e.target.value)}
                  placeholder="Langata"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-ward">Ward</Label>
                <Input
                  id="add-branch-ward"
                  className="px-3"
                  value={form.ward}
                  onChange={(e) => update('ward', e.target.value)}
                  placeholder="Karen"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-area">Area</Label>
                <Input
                  id="add-branch-area"
                  className="px-3"
                  value={form.area}
                  onChange={(e) => update('area', e.target.value)}
                  placeholder="Karen"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-lat">Latitude</Label>
                <Input
                  id="add-branch-lat"
                  className="px-3"
                  inputMode="decimal"
                  value={form.latitude}
                  onChange={(e) => update('latitude', e.target.value)}
                  placeholder="-1.31"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-lng">Longitude</Label>
                <Input
                  id="add-branch-lng"
                  className="px-3"
                  inputMode="decimal"
                  value={form.longitude}
                  onChange={(e) => update('longitude', e.target.value)}
                  placeholder="36.71"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="add-branch-landmark">Nearest landmark</Label>
                <Input
                  id="add-branch-landmark"
                  className="px-3"
                  value={form.nearestLandmark}
                  onChange={(e) => update('nearestLandmark', e.target.value)}
                  placeholder="Hub Karen"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <UserRound className="h-3.5 w-3.5 text-primary" />
              Branch administrator
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-admin-title">Role title</Label>
                <Select
                  value={form.branchAdminTitle || 'UNSPECIFIED'}
                  onValueChange={(v) =>
                    update('branchAdminTitle', v === 'UNSPECIFIED' ? '' : v)
                  }
                >
                  <SelectTrigger id="add-branch-admin-title" className="h-9 px-3">
                    <SelectValue placeholder="Not specified" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNSPECIFIED">Not specified</SelectItem>
                    {BRANCH_ADMIN_TITLES.filter((t) => t.value !== '').map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-admin-name">Branch admin name</Label>
                <Input
                  id="add-branch-admin-name"
                  className="px-3"
                  value={form.branchAdminName}
                  onChange={(e) => update('branchAdminName', e.target.value)}
                  placeholder="Paul Kamau"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-admin-email">Branch admin email</Label>
                <Input
                  id="add-branch-admin-email"
                  type="email"
                  className="px-3"
                  value={form.branchAdminEmail}
                  onChange={(e) => update('branchAdminEmail', e.target.value)}
                  placeholder="paul@school.edu"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-branch-admin-mobile">Branch admin mobile</Label>
                <Input
                  id="add-branch-admin-mobile"
                  type="tel"
                  className="px-3"
                  value={form.branchAdminMobile}
                  onChange={(e) => update('branchAdminMobile', e.target.value)}
                  placeholder="+254722111333"
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            className="h-9"
            onClick={() => handleOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" className="h-9" onClick={() => void handleSubmit()} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? 'Adding branch…' : 'Add branch'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
