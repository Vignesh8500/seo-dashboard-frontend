import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { exportCsv } from '../../utils/csvExport';
import EmptyState from './EmptyState';

export default function DataTable({
  columns,
  rows = [],
  rowKey,
  searchPlaceholder = 'Filter rows…',
  searchable = true,
  defaultSort = null,
  pageSize = 10,
  csvFilename = null,
  onRowClick = null,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try clearing your search filter or choosing a different period.',
  toolbarExtra = null,
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(defaultSort);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(row =>
      columns.some(col => {
        const v = typeof col.sortValue === 'function' ? col.sortValue(row) : row[col.key];
        return v != null && String(v).toLowerCase().includes(q);
      })
    );
  }, [rows, columns, query]);

  const sorted = useMemo(() => {
    if (!sort?.key) return filtered;
    const col = columns.find(c => c.key === sort.key);
    if (!col) return filtered;
    const getVal = row => (typeof col.sortValue === 'function' ? col.sortValue(row) : row[col.key]);
    const copy = [...filtered];
    copy.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return sort.dir === 'asc' ? va - vb : vb - va;
      }
      return sort.dir === 'asc'
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return copy;
  }, [filtered, columns, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  function toggleSort(key) {
    setPage(1);
    setSort(prev => {
      if (prev?.key === key) {
        return { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' };
      }
      return { key, dir: 'desc' };
    });
  }

  return (
    <div className="dt-wrap">
      {(searchable || csvFilename || toolbarExtra) && (
        <div className="dt-toolbar">
          {searchable && (
            <div className="dt-search">
              <Search size={14} className="dt-search-icon" />
              <input
                type="text"
                value={query}
                onChange={e => { setQuery(e.target.value); setPage(1); }}
                placeholder={searchPlaceholder}
              />
            </div>
          )}
          <div className="dt-actions">
            {toolbarExtra}
            {csvFilename && sorted.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => exportCsv(csvFilename, columns, sorted)}
              >
                <Download size={13} /> Export CSV
              </button>
            )}
          </div>
        </div>
      )}

      {pageRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="dt-scroll">
          <table className="dt-table">
            <thead>
              <tr>
                {columns.map(col => {
                  const isSorted = sort?.key === col.key;
                  const Icon = !isSorted ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={col.key}
                      className={`${col.align === 'right' ? 'num' : ''} ${col.hideOnMobile ? 'hide-sm' : ''}`}
                    >
                      {col.sortable !== false ? (
                        <button type="button" className="dt-sort-btn" onClick={() => toggleSort(col.key)}>
                          <span>{col.label}</span>
                          <Icon size={12} className={isSorted ? 'dt-sort-active' : 'dt-sort-idle'} />
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row, idx) => (
                <tr
                  key={rowKey ? rowKey(row, idx) : idx}
                  className={onRowClick ? 'dt-row-clickable' : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map(col => (
                    <td
                      key={col.key}
                      className={`${col.align === 'right' ? 'num tabular' : ''} ${col.hideOnMobile ? 'hide-sm' : ''}`}
                    >
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sorted.length > pageSize && (
        <div className="dt-footer">
          <span className="muted-sm tabular">
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of {sorted.length}
          </span>
          <div className="dt-pager">
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <span className="muted-sm tabular">{safePage} / {totalPages}</span>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
