export function exportCsv(filename, columns, rows) {
  const esc = val => {
    const s = val == null ? '' : String(val);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map(c => esc(c.label)).join(',');
  const lines = rows.map(row =>
    columns.map(c => {
      const raw = typeof c.csvValue === 'function' ? c.csvValue(row) : row[c.key];
      return esc(raw);
    }).join(',')
  );
  const blob = new Blob([[header, ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
