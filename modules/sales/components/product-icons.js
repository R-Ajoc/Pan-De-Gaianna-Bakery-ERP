export function productIconFor(product) {
  const name = String(product?.name || '').toLocaleLowerCase('en-PH');
  if (product?.category === 'Beverages') return 'product-drinks.svg';
  if (product?.category === 'ice-cream' || /ice[\s-]*cream|selecta|cornetto/.test(name)) return 'product-ice-cream.svg';
  if (product?.category === 'beverages') return 'product-coffee.svg';
  if (product?.category === 'drinks' || /\b(soda|sprite|royal|coke|pepsi)\b/.test(name)) return 'product-drinks.svg';
  return 'product-bread.svg';
}
