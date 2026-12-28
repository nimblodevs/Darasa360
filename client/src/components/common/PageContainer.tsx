import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Unified page container widths.
 *
 * The AppShell reserves a fixed sidebar and responsive gutters. On a 1920px
 * display the content region is roughly 1550px wide, so `wide` is sized to
 * fill that region (rather than centering a narrow column and leaving dead
 * space beside the sidebar) while still bounding ultrawide monitors.
 *
 * - `wide`    → dashboards and data-dense tables that fill the content region.
 * - `default` → standard pages and multi-section forms.
 * - `narrow`  → single-column forms and detail views needing a readable measure.
 */
const widthClasses = {
  wide: 'max-w-[100rem]',
  default: 'max-w-[80rem]',
  narrow: 'max-w-[56rem]',
} as const;

export type PageContainerWidth = keyof typeof widthClasses;

export interface PageContainerProps extends HTMLAttributes<HTMLElement> {
  width?: PageContainerWidth;
  as?: ElementType;
  children?: ReactNode;
}

export function PageContainer({
  width = 'default',
  as: Component = 'div',
  className,
  children,
  ...rest
}: PageContainerProps) {
  return (
    <Component className={cn('mx-auto w-full', widthClasses[width], className)} {...rest}>
      {children}
    </Component>
  );
}
