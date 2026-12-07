export function customerDisplayName(source) {
  const customer = source?.customer || source || {};
  if (typeof customer.firstName === 'string' && typeof customer.lastName === 'string') {
    const first = customer.firstName.trim(); const middle = String(customer.middleInitial || '').trim(); const last = customer.lastName.trim();
    return [first, middle ? `${middle.replace(/\.$/, '')}.` : '', last].filter(Boolean).join(' ');
  }
  return String(source?.customerName || customer.customerName || '').trim() || '—';
}

export function customerContactNumber(source) {
  return String(source?.customer?.contactNumber || source?.contactNumber || '');
}

export function customerSearchValues(source) {
  return [customerDisplayName(source), customerContactNumber(source), source?.customer?.firstName, source?.customer?.lastName]
    .filter(Boolean).map(value => String(value));
}

export function pickupBusinessDate(order, businessDate) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(order?.pickupDate || '')) return order.pickupDate;
  const pickupAt = new Date(order?.pickupAt || '');
  return Number.isNaN(pickupAt.getTime()) ? '' : businessDate(pickupAt);
}
