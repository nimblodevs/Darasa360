import * as React from 'react';
import { cn } from '@/lib/utils';

export interface FloatingInputProps extends React.ComponentProps<'input'> {
  label: string;
  startIcon?: React.ReactNode;
  endAdornment?: React.ReactNode;
  containerClassName?: string;
  labelBgClassName?: string;
  showRequiredIndicator?: boolean;
}

const FloatingInput = React.forwardRef<HTMLInputElement, FloatingInputProps>(
  (
    {
      id,
      label,
      startIcon,
      endAdornment,
      className,
      containerClassName,
      labelBgClassName = 'bg-surface',
      showRequiredIndicator = false,
      type = 'text',
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className={cn('group relative', containerClassName)}>
        {startIcon ? (
          <span className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-forest">
            {startIcon}
          </span>
        ) : null}

        <input
          id={inputId}
          ref={ref}
          type={type}
          data-slot="input"
          className={cn(
            'peer flex h-11 w-full min-w-0 rounded-md border border-line bg-surface px-3.5 py-2 text-sm text-ink shadow-xs transition-[color,border-color,box-shadow] outline-hidden',
            'focus-visible:border-forest focus-visible:ring-[3px] focus-visible:ring-forest/15',
            'aria-invalid:border-error aria-invalid:ring-[3px] aria-invalid:ring-error/15',
            'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
            'read-only:bg-soft/60 read-only:text-muted-foreground',
            startIcon ? 'pl-10' : 'pl-3.5',
            endAdornment ? 'pr-11' : 'pr-3.5',
            className
          )}
          {...props}
          placeholder=" "
        />

        <label
          htmlFor={inputId}
          className={cn(
            'pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 px-1 text-sm text-muted-foreground transition-[top,left,font-size,color] duration-150 motion-reduce:transition-none',
            startIcon ? 'left-9' : 'left-3',
            labelBgClassName,
            'peer-focus:top-0 peer-focus:left-3 peer-focus:text-xs peer-focus:font-medium peer-focus:text-forest',
            'peer-[:not(:placeholder-shown)]:top-0 peer-[:not(:placeholder-shown)]:left-3 peer-[:not(:placeholder-shown)]:text-xs peer-[:not(:placeholder-shown)]:font-medium',
            'peer-aria-invalid:text-error'
          )}
        >
          {label}
          {props.required && showRequiredIndicator ? (
            <span aria-hidden="true" className="ml-0.5 text-error before:content-['*']" />
          ) : null}
        </label>

        {endAdornment ? (
          <div className="absolute right-3 top-1/2 z-10 -translate-y-1/2">{endAdornment}</div>
        ) : null}
      </div>
    );
  }
);
FloatingInput.displayName = 'FloatingInput';

export { FloatingInput };
