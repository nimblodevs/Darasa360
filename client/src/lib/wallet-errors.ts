export type WalletErrorCode =
  | 'WAL_INSUFFICIENT_BALANCE'
  | 'WAL_INVALID_AMOUNT'
  | 'WAL_NOT_FOUND'
  | 'WAL_CONCURRENT_MUTATION'
  | 'WAL_FORBIDDEN'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export class WalletApiError extends Error {
  code: WalletErrorCode;
  status?: number;

  constructor(code: WalletErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'WalletApiError';
    this.code = code;
    this.status = status;
  }
}

export const WALLET_ERROR_COPY: Record<WalletErrorCode, string> = {
  WAL_INSUFFICIENT_BALANCE: 'Not enough balance in your wallet for this operation.',
  WAL_INVALID_AMOUNT: 'Enter a valid positive amount.',
  WAL_NOT_FOUND: 'This wallet does not exist.',
  WAL_CONCURRENT_MUTATION: 'Another transaction is in progress. Please wait and try again.',
  WAL_FORBIDDEN: 'You do not have permission to perform this action.',
  NETWORK_ERROR: 'Could not reach the server. Your transaction was not lost — retry safely.',
  UNKNOWN: 'Unable to process the wallet request. Please try again.',
};

const KNOWN_CODES: WalletErrorCode[] = [
  'WAL_INSUFFICIENT_BALANCE',
  'WAL_INVALID_AMOUNT',
  'WAL_NOT_FOUND',
  'WAL_CONCURRENT_MUTATION',
  'WAL_FORBIDDEN',
  'NETWORK_ERROR',
];

export function extractWalletErrorCode(err: unknown): WalletErrorCode {
  if (err instanceof WalletApiError) return err.code;
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : String(err ?? '');

  for (const code of KNOWN_CODES) {
    if (message.includes(code)) return code;
  }

  const normalized = message.toLowerCase();
  if (
    normalized.includes('failed to fetch') ||
    normalized.includes('networkerror') ||
    normalized.includes('network error') ||
    normalized.includes('timeout') ||
    normalized.includes('econnreset') ||
    normalized.includes('503')
  ) {
    return 'NETWORK_ERROR';
  }
  if (normalized.includes('403') || normalized.includes('forbidden') || normalized.includes('permission')) {
    return 'WAL_FORBIDDEN';
  }
  if (normalized.includes('404') || normalized.includes('not found')) {
    return 'WAL_NOT_FOUND';
  }
  if (normalized.includes('409') || normalized.includes('concurrent')) {
    return 'WAL_CONCURRENT_MUTATION';
  }
  if (normalized.includes('insufficient')) {
    return 'WAL_INSUFFICIENT_BALANCE';
  }

  return 'UNKNOWN';
}

export function getWalletErrorMessage(err: unknown): string {
  const code = extractWalletErrorCode(err);
  if (code !== 'UNKNOWN') {
    return WALLET_ERROR_COPY[code];
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return WALLET_ERROR_COPY.UNKNOWN;
}

export function isRetryableWalletNetworkError(err: unknown): boolean {
  return extractWalletErrorCode(err) === 'NETWORK_ERROR';
}

export async function retryIdempotentWalletMutation<T>(
  fn: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      if (attempt > maxRetries || !isRetryableWalletNetworkError(err)) {
        throw err instanceof WalletApiError
          ? err
          : new WalletApiError(extractWalletErrorCode(err), getWalletErrorMessage(err));
      }
      await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** (attempt - 1), 1500)));
    }
  }
}
