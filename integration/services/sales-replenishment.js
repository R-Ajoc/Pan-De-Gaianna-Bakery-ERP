export const salesReplenishmentStorageKey = 'pan-de-gaianna.integration.sales-replenishment.v1';

const requestStatuses = ['pending-manager', 'approved-for-operations', 'rejected', 'fulfilled'];
const eventTypes = ['manager-approved', 'manager-rejected', 'operations-released'];

function clone(value) {
  return structuredClone(value);
}

function validDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function validManagerResponse(response, decision) {
  return response && typeof response === 'object' && response.decision === decision
    && typeof response.note === 'string' && response.note.length <= 500
    && typeof response.respondedBy === 'string' && validDate(response.respondedAt);
}

function validOperationsRelease(release) {
  return release && typeof release === 'object'
    && Number.isSafeInteger(release.quantity) && release.quantity > 0
    && typeof release.pushedBy === 'string' && validDate(release.pushedAt);
}

function validRequest(request) {
  if (!request || typeof request !== 'object'
    || typeof request.id !== 'string' || !request.id
    || typeof request.reference !== 'string' || !request.reference
    || typeof request.productId !== 'string' || !request.productId
    || typeof request.productName !== 'string' || !request.productName
    || typeof request.category !== 'string' || !request.category
    || typeof request.unit !== 'string' || !request.unit
    || !Number.isSafeInteger(request.currentStock) || request.currentStock < 0
    || !Number.isSafeInteger(request.requestedQuantity) || request.requestedQuantity <= 0
    || typeof request.requestedBy !== 'string' || !request.requestedBy
    || !validDate(request.createdAt)
    || !requestStatuses.includes(request.status)) return false;

  const response = request.managerResponse;
  const release = request.operationsRelease;
  if (request.status === 'pending-manager') return response === null && release === null;
  if (request.status === 'approved-for-operations') {
    return validManagerResponse(response, 'approved') && release === null;
  }
  if (request.status === 'rejected') {
    return validManagerResponse(response, 'rejected') && release === null;
  }
  return validManagerResponse(response, 'approved') && validOperationsRelease(release);
}

function validState(state) {
  if (!state || state.version !== 1 || !Array.isArray(state.requests) || !Array.isArray(state.events)) return false;
  const requestIds = new Set();
  const references = new Set();
  for (const request of state.requests) {
    if (!validRequest(request) || requestIds.has(request.id) || references.has(request.reference)) return false;
    requestIds.add(request.id);
    references.add(request.reference);
  }
  const eventIds = new Set();
  for (const event of state.events) {
    if (!event || typeof event.id !== 'string' || eventIds.has(event.id)
      || !requestIds.has(event.requestId) || !eventTypes.includes(event.type)
      || typeof event.title !== 'string' || typeof event.message !== 'string'
      || !validDate(event.createdAt) || (event.readAt !== null && !validDate(event.readAt))) return false;
    eventIds.add(event.id);
  }
  return true;
}

function readState() {
  let raw;
  try {
    if (!globalThis.localStorage) throw new Error('Browser storage is unavailable.');
    raw = globalThis.localStorage.getItem(salesReplenishmentStorageKey);
  } catch {
    throw new Error('Sales and Operations notifications are unavailable because browser storage could not be read.');
  }
  if (raw === null) return { version: 1, requests: [], events: [] };
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    throw new Error('Sales and Operations notifications contain invalid saved data.');
  }
  if (!validState(state)) throw new Error('Sales and Operations notifications contain unsupported saved data.');
  return state;
}

function writeState(state) {
  if (!validState(state)) throw new TypeError('Sales replenishment data failed validation.');
  try {
    if (!globalThis.localStorage) throw new Error('Browser storage is unavailable.');
    globalThis.localStorage.setItem(salesReplenishmentStorageKey, JSON.stringify(state));
  } catch {
    throw new Error('Sales and Operations notifications could not be saved.');
  }
  return clone(state);
}

function uniqueId() {
  if (!globalThis.crypto?.randomUUID) throw new Error('Secure IDs are unavailable; the request was not saved.');
  return globalThis.crypto.randomUUID();
}

function addEvent(state, request, type, title, message, now) {
  state.events.push({
    id: uniqueId(),
    requestId: request.id,
    type,
    title,
    message,
    createdAt: now.toISOString(),
    readAt: null,
  });
}

function findRequest(state, requestId) {
  const request = state.requests.find(item => item.id === requestId);
  if (!request) throw new Error('Sales replenishment request was not found.');
  return request;
}

export function getSalesReplenishmentState() {
  return clone(readState());
}

export function createSalesReplenishmentRequest({
  productId, productName, category, unit, currentStock, requestedQuantity, now = new Date(),
}) {
  if (typeof productId !== 'string' || !productId.trim()
    || typeof productName !== 'string' || !productName.trim()
    || typeof category !== 'string' || !category.trim()
    || typeof unit !== 'string' || !unit.trim()
    || !Number.isSafeInteger(currentStock) || currentStock < 0
    || !Number.isSafeInteger(requestedQuantity) || requestedQuantity <= 0
    || !(now instanceof Date) || Number.isNaN(now.valueOf())) {
    throw new TypeError('Provide a product and valid current and requested stock quantities.');
  }
  const state = readState();
  if (state.requests.some(request => request.productId === productId
    && ['pending-manager', 'approved-for-operations'].includes(request.status))) {
    throw new Error('A request for this product is already awaiting manager or Operations action.');
  }
  const id = uniqueId();
  const request = {
    id,
    reference: `SRQ-${id.slice(0, 8).toUpperCase()}`,
    productId: productId.trim(),
    productName: productName.trim(),
    category: category.trim(),
    unit: unit.trim(),
    currentStock,
    requestedQuantity,
    status: 'pending-manager',
    requestedBy: 'Sales (demo)',
    createdAt: now.toISOString(),
    managerResponse: null,
    operationsRelease: null,
  };
  state.requests.push(request);
  writeState(state);
  return clone(request);
}

export function reviewSalesReplenishmentRequest(requestId, { decision, note = '', now = new Date() } = {}) {
  if (!['approved', 'rejected'].includes(decision) || typeof note !== 'string'
    || note.trim().length > 500 || !(now instanceof Date) || Number.isNaN(now.valueOf())) {
    throw new TypeError('Choose approve or reject and provide a valid response note.');
  }
  if (decision === 'rejected' && note.trim().length < 5) {
    throw new Error('Add a short reason when rejecting a replenishment request.');
  }
  const state = readState();
  const request = findRequest(state, requestId);
  if (request.status !== 'pending-manager') throw new Error('Only requests awaiting manager review can be decided.');
  request.status = decision === 'approved' ? 'approved-for-operations' : 'rejected';
  request.managerResponse = {
    decision,
    note: note.trim(),
    respondedBy: 'Manager (demo)',
    respondedAt: now.toISOString(),
  };
  addEvent(
    state,
    request,
    decision === 'approved' ? 'manager-approved' : 'manager-rejected',
    decision === 'approved' ? 'Manager approved replenishment' : 'Manager rejected replenishment',
    decision === 'approved'
      ? `${request.productName} was approved and sent to Operations.`
      : `${request.productName} was rejected${note.trim() ? `: ${note.trim()}` : '.'}`,
    now,
  );
  writeState(state);
  return clone(request);
}

export function completeSalesReplenishmentRequest(requestId, { quantity, now = new Date() } = {}) {
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || !(now instanceof Date) || Number.isNaN(now.valueOf())) {
    throw new TypeError('Enter a positive whole-number quantity to release.');
  }
  const state = readState();
  const request = findRequest(state, requestId);
  if (request.status === 'fulfilled') {
    if (request.operationsRelease.quantity !== quantity) throw new Error('This request was already released with a different quantity.');
    return clone(request);
  }
  if (request.status !== 'approved-for-operations') throw new Error('Only manager-approved requests can be released by Operations.');
  request.status = 'fulfilled';
  request.operationsRelease = {
    quantity,
    pushedBy: 'Operations (demo)',
    pushedAt: now.toISOString(),
  };
  addEvent(
    state,
    request,
    'operations-released',
    'Operations pushed product to Sales',
    `${quantity} ${request.unit} of ${request.productName} was added to POS stock.`,
    now,
  );
  writeState(state);
  return clone(request);
}

export function markSalesNotificationsRead(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.valueOf())) throw new TypeError('A valid read time is required.');
  const state = readState();
  let changed = false;
  for (const event of state.events) {
    if (event.readAt === null) {
      event.readAt = now.toISOString();
      changed = true;
    }
  }
  return changed ? writeState(state) : clone(state);
}
