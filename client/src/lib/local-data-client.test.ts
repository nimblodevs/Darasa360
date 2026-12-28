import { beforeEach, describe, expect, it } from 'vitest';
import { createLocalDataClient } from '@/lib/local-data-client';

describe('local data client persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps table changes available to a client created after reload', async () => {
    const firstClient = createLocalDataClient();
    const { error } = await firstClient.from('demo_records').insert({
      id: 'record-1',
      value: 'saved locally',
    });

    expect(error).toBeNull();

    const reloadedClient = createLocalDataClient();
    const result = await reloadedClient
      .from('demo_records')
      .select('*')
      .eq('id', 'record-1')
      .maybeSingle();

    expect(result.data).toMatchObject({ id: 'record-1', value: 'saved locally' });
  });

  it('restores the signed-in demo session from local storage', async () => {
    const firstClient = createLocalDataClient();
    await firstClient.auth.signInWithPassword({
      email: 'admin@darasa360.edu',
      password: 'demo1234',
    });

    const reloadedClient = createLocalDataClient();
    const { data } = await reloadedClient.auth.getSession();

    expect(data.session?.user.email).toBe('admin@darasa360.edu');
  });

  it('stores uploaded files locally and returns their saved data URL', async () => {
    const client = createLocalDataClient();
    const file = new File(['demo document'], 'report.txt', { type: 'text/plain' });
    const { error } = await client.storage.from('documents').upload('report.txt', file);

    expect(error).toBeNull();

    const reloadedClient = createLocalDataClient();
    const { data } = reloadedClient.storage.from('documents').getPublicUrl('report.txt');
    expect(data.publicUrl).toMatch(/^data:text\/plain;base64,/);
  });
});
