import type { ComponentProps, ReactNode } from 'react';
import { CheckCircle2, type LucideIcon } from 'lucide-react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface BaseFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  success?: boolean;
  className?: string;
}

interface FormInputProps
  extends BaseFieldProps,
    Omit<ComponentProps<typeof FloatingInput>, 'id' | 'className' | 'label'> {
  icon?: LucideIcon;
  registration?: UseFormRegisterReturn;
  suffix?: ReactNode;
}

export function FormInput({
  id,
  label,
  icon: Icon,
  error,
  hint,
  required,
  success = false,
  className,
  registration,
  suffix,
  ...inputProps
}: FormInputProps) {
  const showSuccess = Boolean(success && !error && !suffix);

  return (
    <div className={cn('space-y-1.5', className)}>
      <FloatingInput
        id={id}
        label={label}
        required={required}
        showRequiredIndicator={required}
        startIcon={Icon ? <Icon aria-hidden="true" className="size-4" /> : undefined}
        endAdornment={
          suffix ? (
            suffix
          ) : showSuccess ? (
            <CheckCircle2 aria-hidden="true" className="size-4 text-success" />
          ) : undefined
        }
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          'bg-card text-foreground',
          suffix ? 'pr-20' : showSuccess ? 'pr-9' : '',
          !error && showSuccess && 'border-success/70 focus-visible:ring-success/30'
        )}
        labelBgClassName="bg-card"
        {...registration}
        {...inputProps}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface FormTextareaProps
  extends BaseFieldProps,
    Omit<ComponentProps<typeof Textarea>, 'id' | 'className'> {
  registration?: UseFormRegisterReturn;
}

export function FormTextarea({
  id,
  label,
  error,
  hint,
  required,
  success = false,
  className,
  registration,
  ...textareaProps
}: FormTextareaProps) {
  const showSuccess = Boolean(success && !error);

  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="flex items-center gap-1 text-xs font-semibold text-deep">
        <span>{label}</span>
        {required ? (
          <span aria-hidden="true" className="text-error before:content-['*']" />
        ) : null}
      </Label>
      <div className="relative">
        <Textarea
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            'min-h-[104px] bg-card px-3 py-2.5 text-foreground transition-colors',
            showSuccess && 'border-success/70 pr-9 focus-visible:ring-success/30'
          )}
          {...registration}
          {...textareaProps}
        />
        {showSuccess ? (
          <CheckCircle2
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 size-4 text-success"
          />
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
