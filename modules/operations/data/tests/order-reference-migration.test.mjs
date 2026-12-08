import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateOrderReferences, migrateOrderReferenceText } from '../order-reference-migration.js';

test('saved PO-### order references are rewritten to PRO-### once, everywhere they appear',()=>{
  const saved={
    'pan-de-gaianna.operations.results.v2':JSON.stringify({version:1,records:{'PO-002':{reference:'RES-002',orderReference:'PO-002'}}}),
    'pan-de-gaianna.operations.batch-processing.v2':JSON.stringify({version:1,batches:{'BR-001|PO-003':{reference:'USE-BR-001-PO-003',orderReference:'PO-003'}}}),
    'pan-de-gaianna.operations.handoffs.v2':JSON.stringify([{reference:'SUB-001',source:'PO-002',payload:{order:'PO-002',plan:'PLN-001'}}]),
    'unrelated.key':JSON.stringify({reference:'PO-009'}),
  };
  const storage={getItem:key=>saved[key]??null,setItem:(key,value)=>{saved[key]=value;}};
  assert.equal(migrateOrderReferences(storage),3);
  const results=JSON.parse(saved['pan-de-gaianna.operations.results.v2']).records;
  assert.deepEqual(Object.keys(results),['PRO-002']);assert.equal(results['PRO-002'].orderReference,'PRO-002');
  const batch=JSON.parse(saved['pan-de-gaianna.operations.batch-processing.v2']).batches['BR-001|PRO-003'];
  assert.equal(batch.reference,'USE-BR-001-PRO-003');assert.equal(batch.orderReference,'PRO-003');
  const handoff=JSON.parse(saved['pan-de-gaianna.operations.handoffs.v2'])[0];
  assert.equal(handoff.source,'PRO-002');assert.equal(handoff.payload.order,'PRO-002');
  assert.equal(JSON.parse(saved['unrelated.key']).reference,'PO-009','Other modules’ storage is left alone');
  assert.equal(migrateOrderReferences(storage),0,'Running again changes nothing');
});

test('only order references are rewritten, not PRO- references or requirement IDs',()=>{
  assert.equal(migrateOrderReferenceText('"PRO-004"'),'"PRO-004"');
  assert.equal(migrateOrderReferenceText('"PO-01 Production order creation"'),'"PO-01 Production order creation"');
  assert.equal(migrateOrderReferenceText('"PO-1234"'),'"PRO-1234"');
});

test('storage without setItem is skipped safely',()=>{
  assert.equal(migrateOrderReferences({getItem:()=>'"PO-001"'}),0);
  assert.equal(migrateOrderReferences(undefined),0);
});
