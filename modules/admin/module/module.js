import { initializeAdminLayout } from '../components/admin-layout.js';
import { findModulePage } from '../components/admin-sidebar.js';

// Hides the module's own sidebar and header inside the Admin workspace. The page applies it before
// drawing (core/api/storage-bridge.js reads it from the frame); the load handler below is the fallback.
const EMBED_STYLE = `
  body > aside,
  body > .ms-shell > aside,
  .sales-sidebar,
  .operations-sidebar,
  .finance-sidebar,
  .hr-sidebar,
  .manager-sidebar,
  .purchasing-sidebar { display:none!important; }

  body > .sales-workspace,
  body > .operations-workspace,
  body > .finance-workspace,
  body > .hr-workspace,
  body > .manager-workspace,
  body > .purchasing-workspace,
  body > .ms-shell > .ms-workspace { margin-left:0!important; width:100%!important; }

  body > .sales-workspace > header,
  body > .operations-workspace > header,
  body > .finance-workspace > header,
  body > .hr-workspace > header,
  body > .manager-workspace > header,
  body > .purchasing-workspace > header,
  body > .ms-shell > .ms-workspace > header { display:none!important; }

  body > .ms-shell { min-height:100vh!important; }
`;

const pageId = new URLSearchParams(window.location.search).get('page') || '';
const selection = findModulePage(pageId);

if (!selection) {
  window.location.replace('../dashboard/dashboard.html');
} else {
  const { module, item } = selection;
  const user = initializeAdminLayout(item.id, `${module.label} / ${item.label}`);

  if (user) {
    document.title = `${item.label} | ${module.label} | Pan De Gaianna Admin`;
    const frame = document.querySelector('#module-frame');
    const status = document.querySelector('#module-status');

    // Finance uses this browser value as its prototype actor name. Keep it aligned
    // with the authenticated administrator while its department header is hidden.
    if (module.id === 'finance') {
      globalThis.localStorage?.setItem('pan-de-gaianna.finance.user', user.fullName);
    }

    frame.title = `${module.label}: ${item.label}`;
    frame.addEventListener('load', () => {
      try {
        const document = frame.contentDocument;
        if (!document?.head) throw new Error('The module document is unavailable.');
        if (!document.querySelector('style[data-admin-module-shell]')) {
          const style = document.createElement('style');
          style.dataset.adminModuleShell = 'true';
          style.textContent = EMBED_STYLE;
          document.head.append(style);
        }
        status.hidden = true;
      } catch (error) {
        status.textContent = 'This module could not be displayed in the Admin workspace.';
        console.error(error);
      }
    });
    frame.dataset.embedStyle = EMBED_STYLE;
    frame.src = new URL(`../../${item.path}`, import.meta.url).href;
  }
}
