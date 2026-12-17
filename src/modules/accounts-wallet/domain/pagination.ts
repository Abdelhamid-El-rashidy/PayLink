import { BadRequestError } from '../../../common/domain/errors';

export interface PageRequest {
  page?: number;
  pageSize?: number;
}

export interface NormalizedPage {
  page: number;
  pageSize: number;
  offset: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

function positiveInteger(value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new BadRequestError(
      'page and pageSize must be positive integers',
      'INVALID_PAGINATION',
    );
  }
  return value;
}

export function normalizePage(request: PageRequest = {}): NormalizedPage {
  const page = positiveInteger(request.page, 1);
  const pageSize = positiveInteger(request.pageSize, DEFAULT_PAGE_SIZE);
  if (pageSize > MAX_PAGE_SIZE) {
    throw new BadRequestError(
      `pageSize must not exceed ${MAX_PAGE_SIZE}`,
      'INVALID_PAGINATION',
      { pageSize },
    );
  }
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/** `items` is one already-sliced page from the store; `total` is the full matching count. */
export function paginate<T>(
  items: ReadonlyArray<T>,
  total: number,
  request: PageRequest = {},
): Page<T> {
  const { page, pageSize } = normalizePage(request);
  const totalPages = Math.ceil(total / pageSize);
  return {
    items: [...items],
    page,
    pageSize,
    total,
    totalPages,
    hasNext: page < totalPages,
  };
}
