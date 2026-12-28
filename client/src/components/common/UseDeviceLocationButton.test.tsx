import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UseDeviceLocationButton } from './UseDeviceLocationButton';

describe('UseDeviceLocationButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fills rounded latitude and longitude from device geolocation', async () => {
    const user = userEvent.setup();
    const onLocated = vi.fn();
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: -1.2920659,
          longitude: 36.8219462,
          accuracy: 10,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      });
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    render(<UseDeviceLocationButton onLocated={onLocated} />);
    await user.click(screen.getByRole('button', { name: /use device location/i }));

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(onLocated).toHaveBeenCalledWith({
      latitude: '-1.292066',
      longitude: '36.821946',
    });
  });
});
