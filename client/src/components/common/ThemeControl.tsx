import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/useUiStore';
import { cn } from '@/lib/utils';

interface ThemeControlProps {
  className?: string;
}

export function ThemeControl({ className }: ThemeControlProps) {
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        'h-10 w-10 shrink-0 rounded-xl border-line bg-surface text-muted-foreground transition-colors hover:bg-soft hover:text-forest',
        className
      )}
    >
      {theme === 'dark' ? (
        <Sun aria-hidden="true" className="h-4 w-4" />
      ) : (
        <Moon aria-hidden="true" className="h-4 w-4" />
      )}
    </Button>
  );
}

export default ThemeControl;
