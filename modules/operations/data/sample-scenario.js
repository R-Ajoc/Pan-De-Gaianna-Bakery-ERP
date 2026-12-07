// One bakery-local date anchor shared by the illustrative Operations fixtures.
// Reload after midnight to advance the scenario; records are never persisted.
function bakeryDate(value) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const part = type => parts.find(item => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
const anchor = new Date();
export const sampleProductionDate = bakeryDate(anchor);
export const sampleNextProductionDate = bakeryDate(new Date(anchor.getTime() + 86400000));
