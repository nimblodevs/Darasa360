import { useEffect, useState } from 'react';
import { Copy, Printer, Save, X } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { getFeePlanAnnualTotal, getFeePlanTermTotal } from '@/lib/fee-plans';
import { formatCurrency, formatDate } from '@/lib/format';
import { schoolInitials } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type {
  AcademicTerm,
  FeeLetterheadSettings,
  FeePlan,
  GradeLevel,
} from '@/types/types';

export function FeeLetterPreviewDocument({
  plan,
  grade,
  terms,
  letterhead,
  logoDataUrl,
  currency,
  onClose,
}: {
  plan: FeePlan;
  grade: GradeLevel | undefined;
  terms: AcademicTerm[];
  letterhead: FeeLetterheadSettings;
  logoDataUrl?: string;
  currency: string;
  onClose?: () => void;
}) {
  const includedTerms = terms.filter((t) => plan.letterConfig.includedTermIds.includes(t.id));
  const activeTerms = includedTerms.length > 0 ? includedTerms : terms;
  const layout = plan.letterConfig.layout;
  const gradeId = grade?.id;

  const lineAmount = (lineKey: string, termId: string): number => {
    const source =
      plan.pricingMode === 'PER_GRADE' && gradeId && plan.gradeTermAmounts?.[gradeId]
        ? plan.gradeTermAmounts[gradeId]
        : plan.termAmounts;
    return Number(source[lineKey]?.[termId] ?? 0);
  };

  const selectedTermsAnnualTotal = activeTerms.reduce(
    (sum, t) => sum + getFeePlanTermTotal(plan, t.id, gradeId),
    0
  );
  const fullYearTotal = getFeePlanAnnualTotal(plan, gradeId);

  const handleCopyText = async () => {
    const lines = [
      `${letterhead.schoolName.toUpperCase()} — FEE STRUCTURE (${plan.academic_year_name})`,
      `Grade: ${grade?.name ?? 'All Grades'}`,
      '',
      ...plan.lineItems.map((line) => {
        const vals = activeTerms
          .map((t) => `${t.name}: ${formatCurrency(lineAmount(line.key, t.id), currency)}`)
          .join(' | ');
        return `• ${line.label}: ${vals}`;
      }),
      '',
      `Total (${activeTerms.map((t) => t.name).join(' + ')}): ${formatCurrency(selectedTermsAnnualTotal, currency)}`,
      `M-Pesa: ${letterhead.mpesaPaybill}`,
      `Bank: ${letterhead.bankDetails}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      toast.success('Fee structure summary copied to clipboard.');
    } catch {
      toast.info('Use Print to save or share this fee letter as PDF.');
    }
  };

  const todayDisplay = formatDate(new Date().toISOString().slice(0, 10));

  return (
    <div
      role="region"
      aria-label="Parent fee structure letter preview"
      className="space-y-4 rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3 print:hidden">
        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Parent fee structure letter preview
          </h4>
          <p className="text-xs text-muted-foreground">
            {plan.name} · {grade?.name ?? 'All grades'} · Print or save as PDF for parents.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyText()}>
            <Copy className="mr-1.5 h-3.5 w-3.5" />
            Copy text
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-forest text-on-forest hover:bg-forest-dark"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Print / Save PDF
          </Button>
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close letter preview"
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </div>

      <div
        className={cn(
          'overflow-hidden rounded-xl border text-foreground shadow-xs print:rounded-none print:border-0 print:shadow-none',
          layout === 'formal_ministry'
            ? 'border-amber-300 bg-[#fbf8ef] p-6 font-serif'
            : layout === 'kenya_circular'
              ? 'border-border bg-white'
              : layout === 'brand_banner'
                ? 'border-border bg-white'
                : 'border-border bg-white p-6'
        )}
      >
        {layout === 'kenya_circular' ? (
          <div className="flex h-2 w-full">
            <span className="flex-1 bg-neutral-900" />
            <span className="flex-1 bg-cinnabar" />
            <span className="flex-1 bg-forest" />
          </div>
        ) : null}

        {layout === 'brand_banner' ? (
          <div className="bg-gradient-to-r from-forest-dark via-forest to-forest-dark px-6 py-5 text-on-forest">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-white/10 text-base font-bold">
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt={letterhead.schoolName}
                      className="h-full w-full bg-white object-contain p-1"
                    />
                  ) : (
                    schoolInitials(letterhead.schoolName)
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight">{letterhead.schoolName}</h2>
                  <p className="text-xs text-on-forest/80">
                    {letterhead.postalAddress}
                    {letterhead.websiteOrEmail ? ` · ${letterhead.websiteOrEmail}` : ''}
                  </p>
                </div>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold uppercase tracking-wider text-mint-strong">
                  Fee Structure
                </p>
                <p className="mt-0.5 text-on-forest/90">{plan.academic_year_name}</p>
              </div>
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            layout === 'kenya_circular' || layout === 'brand_banner' ? 'p-6' : '',
            layout === 'formal_ministry' ? 'border border-amber-700/30 p-5' : ''
          )}
        >
          {layout !== 'brand_banner' ? (
            <div
              className={cn(
                'flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between',
                layout === 'modern_clean' ? 'border-sky-600/40' : 'border-border'
              )}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border font-bold',
                    layout === 'modern_clean'
                      ? 'border-sky-200 bg-sky-50 text-sky-800'
                      : 'border-forest/20 bg-mint text-forest'
                  )}
                >
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt={letterhead.schoolName}
                      className="h-full w-full bg-white object-contain p-1"
                    />
                  ) : (
                    schoolInitials(letterhead.schoolName)
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold uppercase tracking-tight">
                    {letterhead.schoolName}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {letterhead.postalAddress}
                    {letterhead.phone ? ` · Tel: ${letterhead.phone}` : ''}
                    {letterhead.websiteOrEmail ? ` · ${letterhead.websiteOrEmail}` : ''}
                  </p>
                </div>
              </div>
              <div className="text-left text-xs text-muted-foreground sm:text-right">
                <p className="font-mono font-medium text-foreground">
                  REF: {letterhead.circularRefPrefix}/{plan.academic_year_name}
                </p>
                <p className="mt-0.5">Issued: {todayDisplay}</p>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Official School Fee Structure
              </p>
              <h3 className="text-base font-bold text-foreground">
                {grade?.name ?? 'All Grades'} · {plan.academic_year_name}
              </h3>
            </div>
            <span
              className={cn(
                'rounded-md border px-2.5 py-1 text-xs font-semibold',
                layout === 'modern_clean'
                  ? 'border-sky-200 bg-sky-50 text-sky-800'
                  : 'border-forest/20 bg-mint text-forest'
              )}
            >
              Annual total: {formatCurrency(fullYearTotal, currency)}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table
              className={cn(
                'w-full border-collapse text-sm',
                layout === 'classic_official' || layout === 'formal_ministry'
                  ? 'border border-border'
                  : ''
              )}
            >
              <thead>
                <tr
                  className={cn(
                    'border-b text-left text-xs uppercase tracking-wider',
                    layout === 'modern_clean'
                      ? 'border-sky-200 bg-sky-50/60 text-sky-900'
                      : 'border-border bg-page/70 text-muted-foreground'
                  )}
                >
                  <th className="px-3 py-2.5 font-semibold">Fee Votehead</th>
                  {activeTerms.map((term) => (
                    <th key={term.id} className="px-3 py-2.5 text-right font-semibold">
                      {term.name}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {plan.lineItems.map((line) => {
                  const rowSum = activeTerms.reduce(
                    (acc, t) => acc + lineAmount(line.key, t.id),
                    0
                  );
                  return (
                    <tr key={line.key}>
                      <td className="px-3 py-2 font-medium text-foreground">{line.label}</td>
                      {activeTerms.map((term) => (
                        <td key={term.id} className="px-3 py-2 text-right tabular-nums">
                          {formatCurrency(lineAmount(line.key, term.id), currency)}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right font-medium tabular-nums">
                        {formatCurrency(rowSum, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-mint/40 font-semibold">
                  <td className="px-3 py-2.5 text-foreground">Term Total Payable</td>
                  {activeTerms.map((term) => (
                    <td key={term.id} className="px-3 py-2.5 text-right tabular-nums">
                      {formatCurrency(getFeePlanTermTotal(plan, term.id, gradeId), currency)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-right tabular-nums text-forest">
                    {formatCurrency(selectedTermsAnnualTotal, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-border bg-page/50 p-3.5 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                Bank Payment Details
              </p>
              <p className="mt-1 text-foreground">{letterhead.bankDetails}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                Mobile Money (M-Pesa)
              </p>
              <p className="mt-1 text-foreground">{letterhead.mpesaPaybill}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-col justify-between gap-4 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row sm:items-end">
            <p className="max-w-md leading-relaxed">{letterhead.footerNote}</p>
            <div className="shrink-0 text-left sm:text-right">
              <p className="font-semibold text-foreground">{letterhead.signatoryName}</p>
              <p>{letterhead.signatoryTitle}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LetterheadEditorPanel({
  initialValue,
  onSave,
  onCancel,
}: {
  initialValue: FeeLetterheadSettings;
  onSave: (next: FeeLetterheadSettings) => Promise<void> | void;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState<FeeLetterheadSettings>(initialValue);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(initialValue);
  }, [initialValue]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onCancel?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3.5 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border pb-2.5">
        <div>
          <h4 className="text-sm font-semibold text-foreground">
            School letterhead &amp; payment details
          </h4>
          <p className="text-xs text-muted-foreground">
            Saved to your school profile and reused on all parent fee letters.
          </p>
        </div>
        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCancel}
            aria-label="Close letterhead editor"
            className="h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lh-name">School display name</Label>
        <Input
          id="lh-name"
          value={form.schoolName}
          onChange={(e) => setForm((prev) => ({ ...prev, schoolName: e.target.value }))}
          required
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lh-addr">Postal / campus address</Label>
          <Input
            id="lh-addr"
            value={form.postalAddress}
            onChange={(e) => setForm((prev) => ({ ...prev, postalAddress: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lh-web">Website or email</Label>
          <Input
            id="lh-web"
            value={form.websiteOrEmail}
            onChange={(e) => setForm((prev) => ({ ...prev, websiteOrEmail: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lh-phone">Official phone</Label>
          <Input
            id="lh-phone"
            value={form.phone}
            onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lh-ref">Circular reference prefix</Label>
          <Input
            id="lh-ref"
            value={form.circularRefPrefix}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, circularRefPrefix: e.target.value }))
            }
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lh-bank">Bank payment details</Label>
        <Input
          id="lh-bank"
          value={form.bankDetails}
          onChange={(e) => setForm((prev) => ({ ...prev, bankDetails: e.target.value }))}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lh-mpesa">M-Pesa Paybill / Till instructions</Label>
        <Input
          id="lh-mpesa"
          value={form.mpesaPaybill}
          onChange={(e) => setForm((prev) => ({ ...prev, mpesaPaybill: e.target.value }))}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lh-sig-name">Signatory name</Label>
          <Input
            id="lh-sig-name"
            value={form.signatoryName}
            onChange={(e) => setForm((prev) => ({ ...prev, signatoryName: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lh-sig-title">Signatory title</Label>
          <Input
            id="lh-sig-title"
            value={form.signatoryTitle}
            onChange={(e) => setForm((prev) => ({ ...prev, signatoryTitle: e.target.value }))}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lh-footer">Parent footer note</Label>
        <Textarea
          id="lh-footer"
          rows={2}
          value={form.footerNote}
          onChange={(e) => setForm((prev) => ({ ...prev, footerNote: e.target.value }))}
        />
      </div>
      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          size="sm"
          disabled={saving}
          className="bg-forest text-on-forest hover:bg-forest-dark"
        >
          <Save className="mr-1.5 h-3.5 w-3.5" />
          {saving ? 'Saving…' : 'Save letterhead'}
        </Button>
      </div>
    </form>
  );
}

export function FeeLetterPreviewDialog({
  open,
  onOpenChange,
  plan,
  grade,
  terms,
  letterhead,
  logoDataUrl,
  currency,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: FeePlan;
  grade: GradeLevel | undefined;
  terms: AcademicTerm[];
  letterhead: FeeLetterheadSettings;
  logoDataUrl?: string;
  currency: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-3xl print:max-h-none print:border-0 print:shadow-none">
        <DialogHeader className="print:hidden">
          <DialogTitle>Parent fee structure letter preview</DialogTitle>
          <DialogDescription>
            {plan.name} · {grade?.name ?? 'All grades'} · Print or save as PDF for parents.
          </DialogDescription>
        </DialogHeader>
        <FeeLetterPreviewDocument
          plan={plan}
          grade={grade}
          terms={terms}
          letterhead={letterhead}
          logoDataUrl={logoDataUrl}
          currency={currency}
        />
        <DialogFooter className="print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditLetterheadDialog({
  open,
  onOpenChange,
  initialValue,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialValue: FeeLetterheadSettings;
  onSave: (next: FeeLetterheadSettings) => Promise<void> | void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-lg">
        <DialogHeader>
          <DialogTitle>School letterhead &amp; payment details</DialogTitle>
          <DialogDescription>
            Saved to your school profile and reused on all parent fee letters.
          </DialogDescription>
        </DialogHeader>
        <LetterheadEditorPanel
          initialValue={initialValue}
          onSave={onSave}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
