export const DEFAULT_PAGE_SIZE = 10;

export function paginateItems(items, requestedPage, pageSize = DEFAULT_PAGE_SIZE) {
  if (!Array.isArray(items)) throw new TypeError('Pagination items must be an array.');
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) throw new RangeError('Page number must be a positive integer.');
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > DEFAULT_PAGE_SIZE) {
    throw new RangeError(`Page size must be an integer from 1 to ${DEFAULT_PAGE_SIZE}.`);
  }
  const pageCount = Math.ceil(items.length / pageSize);
  const page = pageCount ? Math.min(requestedPage, pageCount) : 1;
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page, pageCount, totalItems: items.length };
}

export function renderPagination(container, { page, pageCount }, onPageChange) {
  container.replaceChildren();
  container.hidden = pageCount <= 1;
  if (container.hidden) return;

  const previous = document.createElement('button');
  previous.type = 'button';
  previous.className = 'button button-secondary pagination-arrow';
  previous.setAttribute('aria-label', 'Previous page');
  previous.textContent = '‹';
  previous.disabled = page <= 1;
  previous.addEventListener('click', () => onPageChange(page - 1));

  const label = document.createElement('span');
  label.className = 'pagination-label';
  label.setAttribute('aria-live', 'polite');
  label.textContent = `Page ${page} of ${pageCount}`;

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'button button-secondary pagination-arrow';
  next.setAttribute('aria-label', 'Next page');
  next.textContent = '›';
  next.disabled = page >= pageCount;
  next.addEventListener('click', () => onPageChange(page + 1));

  container.append(previous, label, next);
}
