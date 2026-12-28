import { useState } from 'react';
import { Loader2, LocateFixed } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Coordinates {
  latitude: string;
  longitude: string;
}

interface UseDeviceLocationButtonProps {
  onLocated: (coords: Coordinates) => void;
  disabled?: boolean;
  className?: string;
}

export function UseDeviceLocationButton({
  onLocated,
  disabled = false,
  className,
}: UseDeviceLocationButtonProps) {
  const [locating, setLocating] = useState(false);

  function handleLocate() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Device location is not supported in this browser.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude.toFixed(6);
        const longitude = position.coords.longitude.toFixed(6);
        onLocated({ latitude, longitude });
        setLocating(false);
        toast.success('Device location applied.');
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          toast.error('Location permission was denied. Allow access in your browser settings.');
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          toast.error('Unable to determine your current device location.');
        } else if (error.code === error.TIMEOUT) {
          toast.error('Location request timed out. Please try again.');
        } else {
          toast.error('Could not retrieve device location.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || locating}
      onClick={handleLocate}
      className={cn('h-8 gap-1.5 whitespace-nowrap text-xs', className)}
    >
      {locating ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <LocateFixed className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      )}
      {locating ? 'Locating…' : 'Use device location'}
    </Button>
  );
}
