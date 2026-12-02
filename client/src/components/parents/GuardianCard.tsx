import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightLeft,
  Ban,
  Check,
  Lock,
  Mail,
  Pencil,
  Phone,
  ShieldOff,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatDate, RELATIONSHIP_LABEL } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  GuardianVisibilityFlags,
  PrimaryGuardianRole,
  StudentGuardianLink,
} from '@/types/types';

export interface GuardianCardProps {
  link: StudentGuardianLink;
  canEditFlags: boolean;
  canTransferPrimary: boolean;
  canRevoke: boolean;
  canHardUnlink: boolean;
  busy?: boolean;
  onUpdateFlags: (guardianId: string, flags: GuardianVisibilityFlags) => Promise<void> | void;
  onTransferPrimary: (guardianId: string, role: PrimaryGuardianRole) => void;
  onRevoke: (link: StudentGuardianLink) => void;
  onHardUnlink: (link: StudentGuardianLink) => void;
}

const FLAG_META: Array<{
  key: keyof GuardianVisibilityFlags;
  label: string;
  description: string;
}> = [
  {
    key: 'can_view_grades',
    label: 'View grades',
    description: 'Academic reports & SBA outcomes',
  },
  {
    key: 'can_view_attendance',
    label: 'View attendance',
    description: 'Daily roll-call & absence history',
  },
  {
    key: 'can_view_finance',
    label: 'View finance (read-only)',
    description: 'See fee invoices & wallet statements',
  },
  {
    key: 'can_view_behavior',
    label: 'View behaviour',
    description: 'Conduct & pastoral records',
  },
  {
    key: 'is_financial_guardian',
    label: 'Financial guardian (agency)',
    description: 'Can authorize wallet payments & settle invoices',
  },
];

export function GuardianCard({
  link,
  canEditFlags,
  canTransferPrimary,
  canRevoke,
  canHardUnlink,
  busy = false,
  onUpdateFlags,
  onTransferPrimary,
  onRevoke,
  onHardUnlink,
}: GuardianCardProps) {
  const isRevoked = Boolean(link.access_revoked_at);
  const holdsPrimaryRole = link.is_primary_fee_payer || link.is_primary_communication;
  const primaryBlockReason = link.is_primary_fee_payer
    ? 'Transfer the fee payer role first.'
    : 'Transfer the primary contact role first.';

  const [editingFlags, setEditingFlags] = useState(false);
  const [draftFlags, setDraftFlags] = useState<GuardianVisibilityFlags>({
    can_view_grades: link.can_view_grades,
    can_view_attendance: link.can_view_attendance,
    can_view_finance: link.can_view_finance,
    can_view_behavior: link.can_view_behavior,
    is_financial_guardian: link.is_financial_guardian,
  });

  const fullName = `${link.guardian.first_name} ${link.guardian.last_name}`.trim();

  function startEditing() {
    setDraftFlags({
      can_view_grades: link.can_view_grades,
      can_view_attendance: link.can_view_attendance,
      can_view_finance: link.can_view_finance,
      can_view_behavior: link.can_view_behavior,
      is_financial_guardian: link.is_financial_guardian,
    });
    setEditingFlags(true);
  }

  async function saveFlags() {
    await onUpdateFlags(link.guardian_id, draftFlags);
    setEditingFlags(false);
  }

  return (
    <Card
      className={cn(
        'rounded-2xl border-border/80 bg-card shadow-xs transition-colors',
        isRevoked && 'border-dashed bg-muted/35 opacity-80'
      )}
    >
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/admin/parents/${link.guardian_id}`}
                className="text-base font-semibold text-foreground underline-offset-2 hover:text-primary hover:underline"
              >
                {fullName}
              </Link>
              <Badge variant="outline">
                {RELATIONSHIP_LABEL[link.relationship] ?? link.relationship}
              </Badge>
              {link.is_primary_fee_payer && !isRevoked ? (
                <Badge className="border-blue-500/30 bg-blue-500/15 text-blue-700 hover:bg-blue-500/20 dark:text-blue-300">
                  Fee payer
                </Badge>
              ) : null}
              {link.is_primary_communication && !isRevoked ? (
                <Badge className="border-purple-500/30 bg-purple-500/15 text-purple-700 hover:bg-purple-500/20 dark:text-purple-300">
                  Primary contact
                </Badge>
              ) : null}
              {isRevoked ? (
                <Badge variant="secondary" className="gap-1 text-muted-foreground">
                  <Lock className="h-3 w-3" />
                  Access revoked
                </Badge>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {link.guardian.phone ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {link.guardian.phone}
                </span>
              ) : null}
              {link.guardian.email ? (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {link.guardian.email}
                </span>
              ) : null}
              {link.guardian.occupation ? (
                <span>
                  {link.guardian.occupation}
                  {link.guardian.employer ? ` · ${link.guardian.employer}` : ''}
                </span>
              ) : null}
            </div>
          </div>

          {!isRevoked && canEditFlags && !editingFlags ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={startEditing}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit permissions
            </Button>
          ) : null}
        </div>

        {isRevoked ? (
          <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              Access revoked on {formatDate(link.access_revoked_at)}
            </p>
            {link.revoked_reason ? (
              <p className="mt-0.5">Reason: {link.revoked_reason}</p>
            ) : null}
          </div>
        ) : editingFlags ? (
          <div className="space-y-3 rounded-xl border border-border/80 bg-muted/25 p-4">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Visibility & financial permissions
              </p>
              <p className="text-xs text-muted-foreground">
                <strong className="font-medium text-foreground">View finance</strong> allows seeing
                invoices, whereas{' '}
                <strong className="font-medium text-foreground">Financial guardian</strong> grants
                payment and wallet settlement authority.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {FLAG_META.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-background px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <Label className="cursor-pointer text-xs font-medium text-foreground">
                      {item.label}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">{item.description}</p>
                  </div>
                  <Switch
                    checked={draftFlags[item.key]}
                    onCheckedChange={(checked) =>
                      setDraftFlags((prev) => ({ ...prev, [item.key]: checked }))
                    }
                    aria-label={item.label}
                    disabled={busy}
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => setEditingFlags(false)}
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void saveFlags()}
              >
                <Check className="h-3.5 w-3.5" />
                Save permissions
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {FLAG_META.map((item) => {
              const enabled = link[item.key];
              return (
                <Badge
                  key={item.key}
                  variant={enabled ? 'secondary' : 'outline'}
                  className={cn(
                    'text-[11px] font-normal',
                    enabled
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'text-muted-foreground'
                  )}
                >
                  {item.label}: {enabled ? 'Allowed' : 'Hidden'}
                </Badge>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {!isRevoked && canTransferPrimary && !link.is_primary_fee_payer ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => onTransferPrimary(link.guardian_id, 'FEE_PAYER')}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Make fee payer
              </Button>
            ) : null}

            {!isRevoked && canTransferPrimary && !link.is_primary_communication ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => onTransferPrimary(link.guardian_id, 'COMMUNICATION')}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Make primary contact
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isRevoked && canRevoke ? (
              holdsPrimaryRole ? (
                <TooltipProvider delayDuration={100}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex" tabIndex={0}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          className="border-destructive/40 text-destructive"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Revoke access
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{primaryBlockReason}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onRevoke(link)}
                >
                  <ShieldOff className="h-3.5 w-3.5" />
                  Revoke access
                </Button>
              )
            ) : null}

            {canHardUnlink ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onHardUnlink(link)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hard unlink
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
