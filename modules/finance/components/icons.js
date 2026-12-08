// Local, decorative SVG icons in the same style as the Operations module (no icon library).
const paths = {
  bread: '<path d="M5 10a4 4 0 0 1 0-8h14a4 4 0 0 1 0 8v10H5Z"/><path d="m9 6 1 3m4-3 1 3"/>',
  cash: '<path d="M3 10 12 4l9 6M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18"/>',
  reports: '<path d="M4 20V4m0 16h16"/><path d="M8 16v-4m4 4V8m4 8v-6"/>',
  approvals: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6Z"/><path d="m9 12 2 2 4-4"/>',
  logout: '<path d="M10 4H4v16h6m4-12 4 4-4 4m-6-4h12"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
};
export function icon(name, className = '') {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.cash}</svg>`;
}
