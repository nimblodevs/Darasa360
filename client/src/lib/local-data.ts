import { createLocalDataClient } from '@/lib/local-data-client';

export const localData = createLocalDataClient();
export const isLocalDemoMode = true;
export type { LocalSession, LocalUser } from '@/lib/local-data-client';
