import type { ModuleKey, WalletPermission } from '@/types/types';

export interface WalletPermissionContext {
  isPlatformAdmin: boolean;
  isAdmin: boolean;
  can: (module: ModuleKey) => boolean;
  hasOwnWallet: boolean;
}

export function hasWalletPermission(
  ctx: WalletPermissionContext,
  permission: WalletPermission
): boolean {
  switch (permission) {
    case 'WALLET_RECONCILE':
      return ctx.isPlatformAdmin;
    case 'WALLET_READ_ALL':
    case 'WALLET_CREDIT':
    case 'WALLET_DEBIT':
      return ctx.isPlatformAdmin || ctx.isAdmin || ctx.can('finance');
    case 'WALLET_READ_OWN':
    case 'WALLET_SETTLE_OWN':
      return ctx.isPlatformAdmin || ctx.hasOwnWallet;
    default:
      return false;
  }
}
