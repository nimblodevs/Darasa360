import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRpc = vi.hoisted(() => vi.fn());

vi.mock('@/lib/local-data', () => ({
  localData: { rpc: mockRpc },
}));

import {
  generateBoardingRoomsAndBeds,
  recordPayment,
  setBoardingEnabled,
} from './api';

describe('recordPayment', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('sends payment details and the idempotency key to the ledger RPC', async () => {
    const invoice = { id: 'invoice-1' };
    mockRpc.mockResolvedValue({ data: invoice, error: null });

    await expect(
      recordPayment('invoice-1', 1250, 'MPESA', 'MPESA-123', 'request-1')
    ).resolves.toBe(invoice);

    expect(mockRpc).toHaveBeenCalledWith('record_invoice_payment_with_details', {
      p_invoice_id: 'invoice-1',
      p_amount: 1250,
      p_method: 'MPESA',
      p_reference: 'MPESA-123',
      p_payment_id: 'request-1',
    });
  });

  it('surfaces payment RPC failures', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'No open fiscal period exists for the payment date' },
    });

    await expect(
      recordPayment('invoice-1', 1250, 'CASH', null, 'request-1')
    ).rejects.toThrow('No open fiscal period exists for the payment date');
  });
});

describe('setBoardingEnabled', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('updates the optional module through its audited database function', async () => {
    const settings = { is_enabled: true };
    mockRpc.mockResolvedValue({ data: settings, error: null });

    await expect(setBoardingEnabled(true)).resolves.toBe(settings);

    expect(mockRpc).toHaveBeenCalledWith('set_boarding_enabled', { p_enabled: true });
  });

  it('surfaces failures instead of treating the module as enabled', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Boarding settings access denied' },
    });

    await expect(setBoardingEnabled(true)).rejects.toThrow('Boarding settings access denied');
  });
});

describe('generateBoardingRoomsAndBeds', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('passes the selected room type to the room generator', async () => {
    const result = { hostel_id: 'hostel-1', rooms_created: 2, beds_created: 8 };
    mockRpc.mockResolvedValue({ data: result, error: null });

    await expect(
      generateBoardingRoomsAndBeds({
        hostel_id: 'hostel-1',
        room_prefix: 'Room',
        first_room_number: 1,
        room_count: 2,
        beds_per_room: 4,
        floor: 'Ground floor',
        room_type: 'CUBICLE',
      })
    ).resolves.toBe(result);

    expect(mockRpc).toHaveBeenCalledWith('generate_boarding_rooms_and_beds', {
      p_hostel_id: 'hostel-1',
      p_room_prefix: 'Room',
      p_first_room_number: 1,
      p_room_count: 2,
      p_beds_per_room: 4,
      p_floor: 'Ground floor',
      p_room_type: 'CUBICLE',
    });
  });
});
