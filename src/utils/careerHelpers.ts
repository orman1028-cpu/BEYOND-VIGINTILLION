import type { CareerPayrollEntry } from '../engine/types';

export type CareerViewTabId =
  | 'floor'
  | 'progression'
  | 'contract'
  | 'leave-overtime'
  | 'business-income'
  | 'exit';
export type PayrollFilter = 'all' | 'on-time' | 'late' | 'overtime';

export const PAYROLL_PAGE_SIZE = 6;

export function filterPayrollEntries(
  entries: readonly CareerPayrollEntry[],
  filter: PayrollFilter
): CareerPayrollEntry[] {
  const reversed = [...entries].reverse();
  if (filter === 'on-time') {
    return reversed.filter((entry) => entry.attendanceStatus === 'on-time');
  }
  if (filter === 'late') {
    return reversed.filter((entry) => entry.attendanceStatus === 'late');
  }
  if (filter === 'overtime') {
    return reversed.filter((entry) => Boolean(entry.overtime));
  }
  return reversed;
}

export interface PaginatedPayrollResult {
  items: CareerPayrollEntry[];
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
}

export function paginatePayrollEntries(
  entries: readonly CareerPayrollEntry[],
  requestedPage: number,
  pageSize = PAYROLL_PAGE_SIZE
): PaginatedPayrollResult {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = entries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
  const startIndex = (page - 1) * safeSize;
  const items = entries.slice(startIndex, startIndex + safeSize);
  const endIndex = startIndex + items.length;
  return {
    items,
    page,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
  };
}

export function formatShiftDuration(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return hours > 0
    ? `${hours}h ${String(minutes).padStart(2, '0')}m`
    : `${minutes}m ${String(remainder).padStart(2, '0')}s`;
}

export function getSuggestedTabForAction(actionId: string): CareerViewTabId {
  if (actionId === 'resolve-blocker') return 'progression';
  return 'floor';
}
