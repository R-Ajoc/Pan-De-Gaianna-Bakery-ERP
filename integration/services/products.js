// New products: when the Manager approves a brand-new recipe, Operations creates a PRDCT-### product
// and sends a 'new-product' request to Inventory. This service registers the product in the database's
// master list and lets Inventory's Products Database answer the request.
import { requestJsonSync } from '../../core/api/backend.js';
import { integrationAvailable } from './id-map.js';
import { recordAudit } from '../../core/api/audit.js';

// Adds the product to the master list (or links another module's ID to it). Returns the canonical ID or null.
export function registerProductInDatabase({ operationsId, name, inventorySku, category, sellingUnit }) {
  if (!integrationAvailable()) return null;
  const result = requestJsonSync('POST', '/api/db/products', { operationsId, name, inventorySku, category, sellingUnit });
  if (!result?.ok) console.warn('[integration] product registration failed', result?.message);
  else if (inventorySku) recordAudit('Registered new product', 'Inventory', inventorySku, `${name} registered as ${inventorySku} (${result.canonicalId}).`);
  return result?.ok ? result.canonicalId : null;
}
