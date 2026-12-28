export async function functionErrorMessage(error: {
  context?: unknown;
  message: string;
}): Promise<string> {
  const { context } = error;
  if (context instanceof Response && !context.bodyUsed) {
    const detail = await context.text();
    if (detail.trim()) return detail;
  }

  if (typeof context === 'string' && context.trim()) return context;

  if (context && typeof context === 'object' && 'message' in context) {
    const detail = context.message;
    if (typeof detail === 'string' && detail.trim()) return detail;
  }

  return error.message;
}
