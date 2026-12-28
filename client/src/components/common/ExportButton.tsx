import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadCsv, downloadXlsx, type ExportColumn } from '@/lib/export';

interface ExportButtonProps<T> {
  filename: string;
  sheetName: string;
  columns: ExportColumn<T>[];
  rows: T[];
  disabled?: boolean;
}

export function ExportButton<T>({
  filename,
  sheetName,
  columns,
  rows,
  disabled = false,
}: ExportButtonProps<T>) {
  const empty = rows.length === 0;
  const stamp = new Date().toISOString().slice(0, 10);

  const run = (format: 'csv' | 'xlsx') => {
    if (empty) return;
    const base = `${filename}-${stamp}`;
    if (format === 'csv') {
      downloadCsv(`${base}.csv`, columns, rows);
    } else {
      downloadXlsx(`${base}.xlsx`, sheetName, columns, rows);
    }
    toast.success(
      `Exported ${rows.length} ${rows.length === 1 ? 'row' : 'rows'} to ${
        format === 'csv' ? 'CSV' : 'Excel'
      }`
    );
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled || empty}>
          <Download className="h-4 w-4" />
          <span className="hidden md:inline">Export</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          {empty ? 'No rows in view' : `${rows.length} rows in view`}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => run('csv')} className="gap-2">
          <FileText className="h-4 w-4" />
          CSV (.csv)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run('xlsx')} className="gap-2">
          <FileSpreadsheet className="h-4 w-4" />
          Excel (.xlsx)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}