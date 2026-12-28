import { describe, expect, it } from 'vitest';
import { functionErrorMessage } from './function-error';

describe('functionErrorMessage', () => {
  it('reads an HTTP response body', async () => {
    await expect(
      functionErrorMessage({
        context: new Response('Function failed', { status: 500 }),
        message: 'Edge Function returned a non-2xx status code',
      })
    ).resolves.toBe('Function failed');
  });

  it('uses a message from a non-Response error context', async () => {
    await expect(
      functionErrorMessage({
        context: new TypeError('Network unavailable'),
        message: 'Failed to send a request to the Edge Function',
      })
    ).resolves.toBe('Network unavailable');
  });

  it('falls back to the SDK error message for contexts without a message or response body', async () => {
    await expect(
      functionErrorMessage({
        context: { text: 'not a method' },
        message: 'Edge Function invocation failed',
      })
    ).resolves.toBe('Edge Function invocation failed');
  });
});
