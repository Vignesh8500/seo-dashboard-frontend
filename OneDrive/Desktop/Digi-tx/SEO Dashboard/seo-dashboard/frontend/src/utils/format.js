export const num = n => (n == null || Number.isNaN(Number(n)) ? '—' : Math.round(Number(n)).toLocaleString('en-US'));
export const dec = (n, digits = 1) => (n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toFixed(digits));
export const pct = p => (p == null ? 'new' : `${p > 0 ? '+' : ''}${Number(p).toFixed(1)}%`);

export function shortUrl(u) {
  try {
    const x = new URL(u);
    return (x.pathname + x.search) || '/';
  } catch {
    return u;
  }
}

export function parseGA4Date(dateStr) {
  const s = String(dateStr || '');
  return new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T00:00:00`);
}

export function formatDateLabel(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDay(s) {
  if (!s) return '';
  return new Date(`${s}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function errText(err, fallback = 'Something went wrong.') {
  return err?.response?.data?.message || (err?.response ? `Server returned ${err.response.status}.` : fallback);
}

export const COMPARE_DEFAULTS = {
  days: '28',
  start: '',
  end: '',
  positionDelta: 3,
  clickPct: 20,
  minClicks: 5,
  minImpressions: 20,
  blogOnly: false,
  country: 'ALL',
};
