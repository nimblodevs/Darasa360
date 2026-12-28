import type { GuardianPermission, ModuleKey } from '@/types/types';

export interface ParPermissionContext {
  isPlatformAdmin: boolean;
  isAdmin: boolean;
  can: (module: ModuleKey) => boolean;
  hasOwnProfile: boolean;
}

export function hasParPermission(
  ctx: ParPermissionContext,
  permission: GuardianPermission
): boolean {
  switch (permission) {
    case 'PAR_READ_OWN':
      return ctx.isPlatformAdmin || ctx.hasOwnProfile;
    case 'PAR_READ_ALL':
      return ctx.isPlatformAdmin || ctx.isAdmin || ctx.can('students') || ctx.can('finance') || ctx.can('invoices');
    case 'PAR_LINK':
    case 'PAR_UPDATE_FLAGS':
    case 'PAR_TRANSFER_PRIMARY':
      return ctx.isPlatformAdmin || ctx.isAdmin || ctx.can('students') || ctx.can('finance');
    case 'PAR_REVOKE':
      return ctx.isPlatformAdmin || ctx.isAdmin;
    case 'PAR_HARD_UNLINK':
      return ctx.isPlatformAdmin;
    default:
      return false;
  }
}
