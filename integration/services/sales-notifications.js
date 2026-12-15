// Sales notifications: messages other modules leave for the cashier, shown under the bell in the
// Sales header (modules/sales/components/sales-header.js). Saved like every module's data, so the
// storage bridge keeps them in the database.
export const salesNotificationsKey = 'pan-de-gaianna.sales.notifications.v1';
const LIMIT = 50;

export function readSalesNotifications() {
  try {
    const list = JSON.parse(globalThis.localStorage?.getItem(salesNotificationsKey));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function save(list) {
  globalThis.localStorage?.setItem(salesNotificationsKey, JSON.stringify(list.slice(0, LIMIT)));
}

// Adds one notification, newest first. Idempotent by id. Returns the notification.
export function addSalesNotification({ id, title, detail = '', href = '', at = new Date().toISOString() }) {
  if (!id || !title) throw new Error('A notification needs an id and a title.');
  const list = readSalesNotifications();
  const existing = list.find(item => item.id === id);
  if (existing) return existing;
  const notification = { id, title, detail, href, at, read: false };
  save([notification, ...list]);
  return notification;
}

export const unreadSalesNotifications = () => readSalesNotifications().filter(item => !item.read).length;

export function markSalesNotificationsRead() {
  const list = readSalesNotifications();
  if (!list.some(item => !item.read)) return;
  save(list.map(item => ({ ...item, read: true })));
}
