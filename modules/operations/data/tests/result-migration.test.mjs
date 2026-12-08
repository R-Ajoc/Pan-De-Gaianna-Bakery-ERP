import test from 'node:test';
import assert from 'node:assert/strict';
import { createResultSeed } from '../production-result-seed.js';

test('unfinished pre-revision results migrate without inventing submission or receipt events', async () => {
  const records=createResultSeed();
  records['PRO-002']={...records['PRO-001'],reference:'RES-002',orderReference:'PRO-002',finalized:false,transfer:undefined};
  globalThis.localStorage={getItem:key=>key==='pan-de-gaianna.operations.results.v2'?JSON.stringify({version:1,records}):null};
  try {
    const {readResultRecords}=await import('../production-results-state.js?migration');
    const result=readResultRecords();
    assert.equal(result['PRO-002'].revision,1);
    assert.equal(result['PRO-002'].inventoryReport,undefined);
    assert.equal(result['PRO-001'].revision,undefined);
    assert.equal(result['PRO-001'].finalized,true);
  } finally {delete globalThis.localStorage;}
});
