import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
  X,
} from 'lucide-react';
import { cn } from '../../lib/cn';
import { paginateItems, sortItems, type SortDirection } from '../../utils/uiLogic';
import { buildCsvDocument, downloadCsvFile } from '../../utils/tableExport';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortValue?: (row: T) => number | string | boolean;
  csvValue?: (row: T) => unknown;
  hideable?: boolean;
  render: (row: T) => ReactNode;
  headerClassName?: string;
  cellClassName?: string;
}

interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly DataTableColumn<T>[];
  getRowKey: (row: T) => string;
  defaultSortKey?: string;
  defaultSortDirection?: SortDirection;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  filterControls?: ReactNode;
  /** Optional filename to enable RFC 4180 CSV export button. */
  exportFilename?: string;
  /** Enables column visibility toggle menu (default true when > 2 columns). */
  columnToggle?: boolean;
  /** Row count threshold at which @tanstack/react-virtual activates (default 60 when pageSize === 0). */
  virtualizeThreshold?: number;
  virtualHeight?: number;
  estimateRowHeight?: number;
}

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
  defaultSortKey,
  defaultSortDirection = 'desc',
  pageSize = 0,
  searchable = false,
  searchPlaceholder = 'Search rows…',
  searchText,
  emptyTitle = 'No matching rows',
  emptyDescription = 'Adjust your search query or filters to view records.',
  filterControls,
  exportFilename,
  columnToggle = columns.length > 2,
  virtualizeThreshold = 60,
  virtualHeight = 440,
  estimateRowHeight = 42,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<SortDirection>(defaultSortDirection);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [hiddenKeys, setHiddenKeys] = useState<string[]>([]);
  const [columnsOpen, setColumnsOpen] = useState(false);

  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const visibleColumns = useMemo(() => {
    const active = columns.filter((col) => !hiddenKeys.includes(col.key));
    return active.length > 0 ? active : columns.slice(0, 1);
  }, [columns, hiddenKeys]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !searchText) return [...rows];
    return rows.filter((row) => searchText(row).toLowerCase().includes(q));
  }, [rows, query, searchText]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filteredRows;
    return sortItems(filteredRows, col.sortValue, sortDir);
  }, [filteredRows, columns, sortKey, sortDir]);

  const paginated = useMemo(() => {
    if (!pageSize || pageSize <= 0) {
      return {
        items: sortedRows,
        page: 1,
        totalPages: 1,
        totalItems: sortedRows.length,
        startIndex: 0,
        endIndex: sortedRows.length,
      };
    }
    return paginateItems(sortedRows, page, pageSize);
  }, [sortedRows, page, pageSize]);

  const shouldVirtualize = pageSize <= 0 && paginated.items.length >= virtualizeThreshold;

  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? paginated.items.length : 0,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => estimateRowHeight,
    overscan: 10,
  });

  const handleSort = (col: DataTableColumn<T>) => {
    if (!col.sortValue) return;
    setPage(1);
    if (sortKey === col.key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(col.key);
      setSortDir('desc');
    }
  };

  const toggleColumn = (key: string) => {
    setHiddenKeys((prev) => {
      if (prev.includes(key)) return prev.filter((item) => item !== key);
      if (visibleColumns.length <= 1) return prev;
      return [...prev, key];
    });
  };

  const handleExportCsv = () => {
    if (!exportFilename) return;
    const csv = buildCsvDocument(
      sortedRows,
      visibleColumns.map((col) => ({
        header: col.header,
        value: (row: T) => {
          if (col.csvValue) return col.csvValue(row);
          if (col.sortValue) return col.sortValue(row);
          return '';
        },
      }))
    );
    downloadCsvFile(exportFilename, csv);
  };

  const showToolbar = searchable || Boolean(filterControls) || Boolean(exportFilename) || columnToggle;

  return (
    <div className="space-y-3">
      {showToolbar && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            {searchable && (
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full border border-[var(--border-default)] bg-[var(--bg-inset)] pl-8 pr-8 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--border-gold-strong)] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {filterControls && <div className="flex flex-wrap items-center gap-2">{filterControls}</div>}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {columnToggle && (
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={columnsOpen}
                  aria-label="Toggle visible columns"
                  onClick={() => setColumnsOpen((open) => !open)}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-gold)] hover:text-[var(--accent-champagne)]"
                >
                  <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Columns</span>
                </button>
                {columnsOpen && (
                  <div className="absolute right-0 top-[calc(100%+6px)] z-30 min-w-[180px] border border-[var(--border-gold)] bg-[var(--bg-elevated)] p-2 shadow-[var(--shadow-luxury-gold)]">
                    <div className="mb-1.5 border-b border-[var(--border-subtle)] px-1 pb-1 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                      Visible columns
                    </div>
                    <div className="space-y-1">
                      {columns.map((col) => {
                        const checked = !hiddenKeys.includes(col.key);
                        const locked = col.hideable === false || (checked && visibleColumns.length <= 1);
                        return (
                          <label
                            key={col.key}
                            className={cn(
                              'flex items-center gap-2 px-1.5 py-1 text-[11px]',
                              locked ? 'cursor-not-allowed opacity-55' : 'cursor-pointer hover:bg-white/[0.04]'
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggleColumn(col.key)}
                              className="accent-[#D4AF37]"
                            />
                            <span className="truncate text-[var(--text-primary)]">{col.header}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {exportFilename && (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={sortedRows.length === 0}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 border border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.06] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-champagne)] transition-colors hover:bg-[var(--accent-gold)]/[0.14] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
            )}
          </div>
        </div>
      )}

      {paginated.items.length === 0 ? (
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-6 text-center space-y-1">
          <div className="text-xs font-medium text-[var(--text-primary)]">{emptyTitle}</div>
          <p className="text-[11px] text-[var(--text-muted)]">{emptyDescription}</p>
        </div>
      ) : (
        <div
          ref={scrollParentRef}
          style={shouldVirtualize ? { maxHeight: `${virtualHeight}px` } : undefined}
          className={cn(
            'overflow-x-auto border border-[var(--border-subtle)] bg-[var(--bg-inset)]/40',
            shouldVirtualize && 'overflow-y-auto'
          )}
        >
          <table className="w-full text-xs text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[var(--bg-surface)]/95 border-b border-[var(--border-gold)]/50">
              <tr className="text-[var(--text-secondary)]">
                {visibleColumns.map((col) => {
                  const isSorted = sortKey === col.key;
                  const alignRight = col.align === 'right';
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={
                        !col.sortValue
                          ? undefined
                          : isSorted
                            ? sortDir === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                      }
                      className={cn(
                        'py-2.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em]',
                        alignRight ? 'text-right' : 'text-left',
                        col.headerClassName
                      )}
                    >
                      {col.sortValue ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col)}
                          className={cn(
                            'inline-flex items-center gap-1 font-semibold uppercase tracking-[0.12em] transition-colors hover:text-[var(--accent-champagne)] cursor-pointer whitespace-nowrap',
                            isSorted ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-secondary)]',
                            alignRight && 'flex-row-reverse'
                          )}
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
              {shouldVirtualize ? (
                <>
                  {virtualizer.getVirtualItems().length > 0 && virtualizer.getVirtualItems()[0].start > 0 && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={visibleColumns.length}
                        style={{ height: `${virtualizer.getVirtualItems()[0].start}px`, padding: 0 }}
                      />
                    </tr>
                  )}
                  {virtualizer.getVirtualItems().map((vRow) => {
                    const row = paginated.items[vRow.index];
                    return (
                      <tr
                        key={getRowKey(row)}
                        data-index={vRow.index}
                        className="hover:bg-[#D4AF37]/[0.045] transition-colors"
                      >
                        {visibleColumns.map((col) => (
                          <td
                            key={col.key}
                            className={cn(
                              'py-2.5 px-3',
                              col.align === 'right' ? 'text-right' : 'text-left',
                              col.cellClassName
                            )}
                          >
                            {col.render(row)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {virtualizer.getVirtualItems().length > 0 && (() => {
                    const items = virtualizer.getVirtualItems();
                    const lastEnd = items[items.length - 1].end;
                    const bottomPad = Math.max(0, virtualizer.getTotalSize() - lastEnd);
                    return bottomPad > 0 ? (
                      <tr aria-hidden="true">
                        <td
                          colSpan={visibleColumns.length}
                          style={{ height: `${bottomPad}px`, padding: 0 }}
                        />
                      </tr>
                    ) : null;
                  })()}
                </>
              ) : (
                paginated.items.map((row) => (
                  <tr key={getRowKey(row)} className="hover:bg-[#D4AF37]/[0.045] transition-colors">
                    {visibleColumns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          'py-2.5 px-3',
                          col.align === 'right' ? 'text-right' : 'text-left',
                          col.cellClassName
                        )}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {shouldVirtualize && (
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
          <span>Virtualized view · {paginated.totalItems.toLocaleString('en-US')} rows</span>
          <span>60fps windowing active</span>
        </div>
      )}

      {pageSize > 0 && paginated.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
          <span className="font-mono tabular-nums">
            Showing {paginated.startIndex + 1}–{paginated.endIndex} of {paginated.totalItems}
          </span>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              disabled={paginated.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex min-h-[32px] items-center gap-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1 text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="h-3 w-3" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <span className="px-2 font-mono tabular-nums text-[var(--text-primary)]">
              {paginated.page} / {paginated.totalPages}
            </span>
            <button
              type="button"
              disabled={paginated.page >= paginated.totalPages}
              onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
              className="inline-flex min-h-[32px] items-center gap-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1 text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <span>Next</span>
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
