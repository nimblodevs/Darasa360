import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AuthActionButtonProps extends Omit<ButtonProps, 'children'> {
  loading?: boolean;
  loadingLabel: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children: ReactNode;
}

export function AuthActionButton({
  loading = false,
  loadingLabel,
  leadingIcon,
  trailingIcon,
  disabled,
  className,
  children,
  ...props
}: AuthActionButtonProps) {
  return (
    <Button
      aria-busy={loading}
      data-loading={loading ? 'true' : undefined}
      disabled={Boolean(disabled || loading)}
      className={cn(
        'relative h-11 w-full overflow-hidden rounded-md text-sm font-medium transition-[transform,background-color,box-shadow] motion-reduce:transition-none',
        loading && 'cursor-wait disabled:opacity-90',
        className
      )}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          <span>{loadingLabel}</span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 animate-pulse bg-current/35 motion-reduce:animate-none"
          />
        </>
      ) : (
        <>
          {leadingIcon}
          <span>{children}</span>
          {trailingIcon}
        </>
      )}
    </Button>
  );
}
