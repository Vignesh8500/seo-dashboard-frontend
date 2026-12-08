const RECENT_KEY = 'seo-dashboard-recent-clients';
const MAX_RECENT = 6;

export function addToRecentClients(clientId, clientName) {
  if (!clientId || !clientName) return;
  try {
    const existing = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    const filtered = existing.filter(c => String(c.id) !== String(clientId));
    const updated = [{ id: String(clientId), name: clientName, visitedAt: Date.now() }, ...filtered].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch {
    /* ignore storage errors */
  }
}

export function getRecentClients() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}
