import { Check } from 'lucide-react';
import { FEE_LETTER_LAYOUTS } from '@/lib/fee-plans';
import { cn } from '@/lib/utils';
import type { FeeLetterLayoutId } from '@/types/types';

function LayoutMiniature({ id }: { id: FeeLetterLayoutId }) {
  if (id === 'classic_official') {
    return (
      <div className="h-12 w-full overflow-hidden rounded border border-border bg-white p-1.5">
        <div className="mx-auto mb-1 h-1.5 w-10 rounded-xs bg-foreground/70" />
        <div className="mx-auto mb-1.5 h-1 w-14 rounded-xs bg-muted-foreground/30" />
        <div className="space-y-1 border-t border-foreground/30 pt-1">
          <div className="h-1 w-full bg-muted/80" />
          <div className="h-1 w-4/5 bg-muted/60" />
          <div className="h-1 w-full bg-muted/80" />
        </div>
      </div>
    );
  }
  if (id === 'modern_clean') {
    return (
      <div className="h-12 w-full overflow-hidden rounded border border-border bg-white p-1.5">
        <div className="mb-1.5 h-1.5 w-full rounded-xs bg-sky-700" />
        <div className="flex items-center justify-between gap-1">
          <div className="h-1.5 w-9 rounded-xs bg-slate-800" />
          <div className="h-1.5 w-4 rounded-xs bg-sky-100" />
        </div>
        <div className="mt-1.5 space-y-1">
          <div className="h-1 w-full rounded-xs bg-slate-100" />
          <div className="h-1 w-3/4 rounded-xs bg-slate-100" />
        </div>
      </div>
    );
  }
  if (id === 'formal_ministry') {
    return (
      <div className="h-12 w-full overflow-hidden rounded border border-amber-300/80 bg-[#fbf8ef] p-1.5">
        <div className="h-full border border-amber-700/30 p-1">
          <div className="mx-auto mb-1 h-1 w-8 bg-amber-900/60" />
          <div className="mx-auto mb-1.5 h-1 w-12 bg-amber-900/30" />
          <div className="h-1 w-full bg-amber-900/15" />
        </div>
      </div>
    );
  }
  if (id === 'compact') {
    return (
      <div className="h-12 w-full overflow-hidden rounded border border-border bg-white p-1.5">
        <div className="mb-1 flex items-center justify-between border-b border-border pb-1">
          <div className="h-1.5 w-8 bg-foreground/80" />
          <div className="h-1.5 w-5 bg-muted-foreground/40" />
        </div>
        <div className="grid grid-cols-3 gap-1">
          <div className="col-span-2 h-5 rounded-xs bg-muted/50" />
          <div className="h-5 rounded-xs bg-mint/70" />
        </div>
      </div>
    );
  }
  if (id === 'brand_banner') {
    return (
      <div className="h-12 w-full overflow-hidden rounded border border-border bg-white">
        <div className="h-4 w-full bg-gradient-to-r from-forest-dark to-forest px-1.5 py-1">
          <div className="h-1.5 w-10 rounded-xs bg-white/80" />
        </div>
        <div className="space-y-1 p-1.5">
          <div className="h-1 w-full bg-mint" />
          <div className="h-1 w-4/5 bg-muted/60" />
        </div>
      </div>
    );
  }
  return (
    <div className="h-12 w-full overflow-hidden rounded border border-border bg-white">
      <div className="flex h-1 w-full">
        <span className="flex-1 bg-neutral-900" />
        <span className="flex-1 bg-cinnabar" />
        <span className="flex-1 bg-forest" />
      </div>
      <div className="space-y-1 p-1.5">
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-forest/20" />
          <span className="h-1.5 w-10 bg-foreground/75" />
        </div>
        <div className="h-1 w-full bg-muted/60" />
        <div className="h-1 w-4/5 bg-muted/40" />
      </div>
    </div>
  );
}

export function FeeLetterLayoutSelector({
  value,
  onChange,
  compact = false,
}: {
  value: FeeLetterLayoutId;
  onChange: (layout: FeeLetterLayoutId) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'grid gap-2.5',
        compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
      )}
    >
      {FEE_LETTER_LAYOUTS.map((layout) => {
        const selected = value === layout.id;
        return (
          <button
            key={layout.id}
            type="button"
            onClick={() => onChange(layout.id)}
            aria-pressed={selected}
            className={cn(
              'group relative flex flex-col rounded-xl border p-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest',
              selected
                ? 'border-forest bg-mint-soft/70 ring-1 ring-forest'
                : 'border-border bg-card hover:border-line-strong hover:bg-soft/40'
            )}
          >
            {selected ? (
              <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-forest text-on-forest shadow-xs">
                <Check className="h-2.5 w-2.5" />
              </span>
            ) : null}
            <LayoutMiniature id={layout.id} />
            <p className="mt-2 text-xs font-semibold leading-tight text-foreground">{layout.name}</p>
            <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-muted-foreground">
              {layout.description}
            </p>
          </button>
        );
      })}
    </div>
  );
}
