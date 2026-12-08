export function isValidQuantity(quantity) {
  return Number.isSafeInteger(quantity) && quantity > 0;
}

export function quantityError(quantity, availableQuantity) {
  if (!isValidQuantity(quantity)) return 'Enter a positive whole-number quantity.';
  if (!Number.isSafeInteger(availableQuantity) || availableQuantity < 0) return 'Current stock availability could not be verified.';
  if (quantity > availableQuantity) return `Only ${availableQuantity} available. Reduce the quantity to continue.`;
  return '';
}

export function filterProducts(products, query = '', category = 'all') {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return products.filter(product => (category === 'all' || product.category === category)
    && (!term || product.name.toLocaleLowerCase('en-PH').includes(term)
      || product.productId.toLocaleLowerCase('en-PH').includes(term)));
}

export function getStockAlerts(products) {
  return products.filter(product => product.stockStatus === 'low' || product.stockStatus === 'out');
}

export function groupProductsByCategory(products, categories) {
  if (!Array.isArray(products) || !Array.isArray(categories)) throw new TypeError('Products and categories must be arrays.');
  return categories.map(category => ({ category, products: products.filter(product => product.category === category) }))
    .filter(group => group.products.length > 0);
}

export function calculateCart(cart) {
  let totalQuantity = 0;
  let subtotalCentavos = 0;
  const lines = cart.map(item => {
    if (!isValidQuantity(item.quantity) || !Number.isSafeInteger(item.unitPriceCentavos) || item.unitPriceCentavos < 0) {
      throw new TypeError('Cart contains an invalid quantity or unit price.');
    }
    const lineSubtotalCentavos = item.unitPriceCentavos * item.quantity;
    if (!Number.isSafeInteger(lineSubtotalCentavos)) throw new RangeError('Cart line total exceeds the supported amount.');
    totalQuantity += item.quantity;
    subtotalCentavos += lineSubtotalCentavos;
    if (!Number.isSafeInteger(totalQuantity) || !Number.isSafeInteger(subtotalCentavos)) throw new RangeError('Cart total exceeds the supported amount.');
    return { ...item, lineSubtotalCentavos };
  });
  return { lines, totalQuantity, subtotalCentavos, totalCentavos: subtotalCentavos };
}

export function validateCartForPayment(cart, products, availabilityById) {
  const errors = [];
  const priceChanges = [];
  const productById = new Map(products.map(product => [product.productId, product]));
  const seen = new Set();
  if (!cart.length) errors.push('Add at least one product before preparing an order.');

  for (const item of cart) {
    if (seen.has(item.productId)) errors.push(`${item.name}: duplicate cart lines must be combined.`);
    seen.add(item.productId);
    if (!isValidQuantity(item.quantity)) {
      errors.push(`${item.name}: quantity must be a positive whole number.`);
      continue;
    }
    const product = productById.get(item.productId);
    if (!product || product.sellable === false) {
      errors.push(`${item.name}: this product is no longer available for sale.`);
      continue;
    }
    if (!Number.isSafeInteger(product.priceCentavos) || product.priceCentavos < 0) {
      errors.push(`${item.name}: the current price could not be verified.`);
      continue;
    }
    const availableQuantity = availabilityById.get(item.productId);
    const stockError = quantityError(item.quantity, availableQuantity);
    if (stockError) errors.push(`${item.name}: ${stockError}`);
    if (product.priceCentavos !== item.unitPriceCentavos) {
      priceChanges.push({ productId: item.productId, name: product.name, previousPriceCentavos: item.unitPriceCentavos, currentPriceCentavos: product.priceCentavos });
    }
  }

  return { valid: errors.length === 0 && priceChanges.length === 0, errors, priceChanges };
}
