import test from 'node:test';
import assert from 'node:assert/strict';
import { createResultSeed } from '../production-result-seed.js';

test('unfinished pre-revision results migrate without inventing submission or receipt events', async () => {
  const records=createResultSeed();
  records['PO-002']={...records['PO-001'],reference:'RES-002',orderReference:'PO-002',finalized:false,transfer:undefined};
  globalThis.localStorage={getItem:key=>key==='pan-de-gaianna.operations.results.v1'?JSON.stringify({version:1,records}):null};
  try {
    const {readResultRecords}=await import('../production-results-state.js?migration');
    const result=readResultRecords();
    assert.equal(result['PO-002'].revision,1);
    assert.equal(result['PO-002'].inventoryReport,undefined);
    assert.equal(result['PO-001'].revision,undefined);
    assert.equal(result['PO-001'].finalized,true);
  } finally {delete globalThis.localStorage;}
});
