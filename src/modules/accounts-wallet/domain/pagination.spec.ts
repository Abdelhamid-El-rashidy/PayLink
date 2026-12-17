import { PageRequest, normalizePage, paginate } from './pagination';

describe('history pagination', () => {
  it('defaults to page 1 with 20 entries per page', () => {
    expect(normalizePage({})).toEqual({ page: 1, pageSize: 20, offset: 0 });
    expect(normalizePage({ page: 3, pageSize: 10 })).toEqual({
      page: 3,
      pageSize: 10,
      offset: 20,
    });
  });

  it('rejects invalid page or page size', () => {
    const invalid: PageRequest[] = [
      { page: 0 },
      { page: -1 },
      { page: 1.5 },
      { pageSize: 0 },
      { pageSize: 101 },
      { pageSize: 2.5 },
    ];
    for (const request of invalid) {
      expect(() => normalizePage(request)).toThrow(
        expect.objectContaining({ code: 'INVALID_PAGINATION' }),
      );
    }
  });

  it('returns the requested slice with paging metadata', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    expect(paginate(items, items.length, { page: 2, pageSize: 2 })).toEqual({
      items: ['c', 'd'],
      page: 2,
      pageSize: 2,
      total: 5,
      totalPages: 3,
      hasNext: true,
    });
  });

  it('returns an empty page without an error when there are no entries', () => {
    expect(paginate([], 0, {})).toEqual({
      items: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
      hasNext: false,
    });
  });

  it('reports the last page accurately', () => {
    expect(paginate(['a', 'b', 'c', 'd', 'e'], 5, { page: 3, pageSize: 2 })).toEqual({
      items: ['e'],
      page: 3,
      pageSize: 2,
      total: 5,
      totalPages: 3,
      hasNext: false,
    });
  });
});
