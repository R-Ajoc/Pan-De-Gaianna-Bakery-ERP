export function createTablePagination(container, onPageChange) {
  let currentPage = 1;
  let pageSize = 10;

  container.addEventListener('click', event => {
    const button = event.target.closest('[data-page-action]');
    if (!button || button.disabled) return;
    currentPage += button.dataset.pageAction === 'next' ? 1 : -1;
    onPageChange();
  });

  container.addEventListener('change', event => {
    if (!event.target.matches('[data-page-size]')) return;
    pageSize = Number(event.target.value);
    currentPage = 1;
    onPageChange();
  });

  return {
    render(items, renderRow) {
      const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
      currentPage = Math.min(currentPage, pageCount);
      const startIndex = (currentPage - 1) * pageSize;
      const start = items.length ? startIndex + 1 : 0;
      const end = Math.min(startIndex + pageSize, items.length);

      container.innerHTML = `
        <div class="table-pagination" role="navigation" aria-label="Table pagination">
          <span class="pagination-summary">Showing ${start}–${end} of ${items.length}</span>
          <label class="pagination-size">Rows per page
            <select data-page-size aria-label="Rows per page">
              ${[10, 25, 50].map(size => `<option value="${size}" ${pageSize === size ? 'selected' : ''}>${size}</option>`).join('')}
            </select>
          </label>
          <div class="pagination-actions">
            <button type="button" class="btn small" data-page-action="previous" ${currentPage === 1 ? 'disabled' : ''}>Previous</button>
            <span aria-live="polite">Page ${items.length ? currentPage : 0} of ${items.length ? pageCount : 0}</span>
            <button type="button" class="btn small" data-page-action="next" ${currentPage >= pageCount ? 'disabled' : ''}>Next</button>
          </div>
        </div>`;
      return items.slice(startIndex, startIndex + pageSize).map(renderRow).join('');
    },
    reset() {
      currentPage = 1;
    },
  };
}
