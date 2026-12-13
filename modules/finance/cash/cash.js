import { cashBalances } from '../data/cash.js';
import { find, table, peso, initPage, safeRender } from '../components/finance-ui.js';

// The bakery pays and collects in cash only: one account, Cash on hand.
function render() {
  find('#accounts').replaceChildren(table([['Account'], ['Opening', 'num'], ['Balance', 'num']],
    cashBalances().map(item => [item.name, peso(item.openingBalance), peso(item.balance)])));
}
initPage('cash');
window.addEventListener('storage', () => safeRender(render));
safeRender(render);
