import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function WalletAccessDenied({
  title = 'Access denied',
  message = 'You do not have permission to view this wallet resource.',
  fallbackTo = '/wallet',
  fallbackLabel = 'Back to my wallet',
}: {
  title?: string;
  message?: string;
  fallbackTo?: string;
  fallbackLabel?: string;
}) {
  return (
    <Card className="mx-auto max-w-lg rounded-2xl border-border/80 bg-card shadow-xs">
      <CardContent className="flex flex-col items-center gap-4 px-6 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
          <ShieldAlert className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to={fallbackTo}>{fallbackLabel}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
