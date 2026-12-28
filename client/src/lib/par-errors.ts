export type ParErrorCode =
  | 'PAR_LINK_EXISTS'
  | 'PAR_LINK_REVOKED'
  | 'PAR_PRIMARY_FEE_PAYER_MUST_TRANSFER'
  | 'PAR_PRIMARY_COMM_MUST_TRANSFER'
  | 'PAR_NO_PRIMARY_FEE_PAYER'
  | 'PAR_NO_PRIMARY_COMMUNICATION'
  | 'PAR_HARD_UNLINK_FORBIDDEN'
  | 'PAR_FORBIDDEN'
  | 'UNKNOWN';

export class ParApiError extends Error {
  code: ParErrorCode;
  status?: number;

  constructor(code: ParErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'ParApiError';
    this.code = code;
    this.status = status;
  }
}

export const PAR_ERROR_COPY: Record<ParErrorCode, string> = {
  PAR_LINK_EXISTS: 'This guardian is already linked to this student.',
  PAR_LINK_REVOKED: 'This link was revoked and cannot be modified. Link a new guardian instead.',
  PAR_PRIMARY_FEE_PAYER_MUST_TRANSFER:
    'Transfer the fee payer role to another guardian before revoking this one.',
  PAR_PRIMARY_COMM_MUST_TRANSFER:
    'Transfer the primary contact role to another guardian before revoking this one.',
  PAR_NO_PRIMARY_FEE_PAYER:
    'This student has no primary fee payer. Link one before continuing.',
  PAR_NO_PRIMARY_COMMUNICATION:
    'This student has no primary communication guardian. Link one before continuing.',
  PAR_HARD_UNLINK_FORBIDDEN:
    'This guardian has financial or academic records. Revoke access instead of removing the link.',
  PAR_FORBIDDEN: "You don't have permission to manage guardians.",
  UNKNOWN: 'Unable to complete the guardian request. Please try again.',
};

const KNOWN_CODES: ParErrorCode[] = [
  'PAR_LINK_EXISTS',
  'PAR_LINK_REVOKED',
  'PAR_PRIMARY_FEE_PAYER_MUST_TRANSFER',
  'PAR_PRIMARY_COMM_MUST_TRANSFER',
  'PAR_NO_PRIMARY_FEE_PAYER',
  'PAR_NO_PRIMARY_COMMUNICATION',
  'PAR_HARD_UNLINK_FORBIDDEN',
  'PAR_FORBIDDEN',
];

export function extractParErrorCode(err: unknown): ParErrorCode {
  if (err instanceof ParApiError) return err.code;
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
  if (normalized.includes('403') || normalized.includes('forbidden') || normalized.includes('permission')) {
    return 'PAR_FORBIDDEN';
  }
  return 'UNKNOWN';
}

export function getParErrorMessage(err: unknown): string {
  const code = extractParErrorCode(err);
  if (code !== 'UNKNOWN') {
    return PAR_ERROR_COPY[code];
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return PAR_ERROR_COPY.UNKNOWN;
}
