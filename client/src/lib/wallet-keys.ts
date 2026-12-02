export const walletKeys = {
  overview: (parentId: string) => ['wallet', parentId, 'overview'] as const,
  transactions: (parentId: string, filters?: unknown) =>
    ['wallet', parentId, 'transactions', filters ?? {}] as const,
  settleInvoices: (parentId: string) => ['wallet', parentId, 'settle-invoices'] as const,
  adminList: (params?: unknown) => ['admin', 'wallets', 'list', params ?? {}] as const,
  detail: (parentId: string) => ['admin', 'wallets', parentId, 'detail'] as const,
  reconcile: () => ['admin', 'wallets', 'reconcile'] as const,
};
