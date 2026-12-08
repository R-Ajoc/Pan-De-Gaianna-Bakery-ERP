import './order-reference-migration.js';
import { readHandoffs } from './handoff-store.js';
import { readReceiverState } from './mock-receiver-state.js';
import { createResultSeed } from './production-result-seed.js';

export const resultStorageKey='pan-de-gaianna.operations.results.v2';
let records;
export let resultStorageNotice='';
export function readResultRecords() {
  if(!records){
    try {
      const raw=globalThis.localStorage?.getItem(resultStorageKey);
      if(raw){const value=JSON.parse(raw);if(value.version!==1||!value.records||typeof value.records!=='object'||Array.isArray(value.records))throw new Error('Invalid results');records=value.records;}
    }catch{resultStorageNotice='Saved results could not be read. Sample records are shown.';}
    records||=createResultSeed();
  }
  const projected = structuredClone(records);
  const handoffs = readHandoffs(), receiver = readReceiverState();
  for (const record of Object.values(projected)) {
    // Migrate unfinished records; historical completed fixtures stay untouched.
    if (!record.finalized && !record.revision) record.revision = 1;
    delete record.inventoryReport;
    delete record.materialReturn;
    const submissions = handoffs.filter(item => item.source === record.reference && item.payload.revision === (record.revision || 0));
    const report = submissions.find(item => item.kind === 'production-report');
    if (report) record.inventoryReport = {reference:report.reference, submissionReference:report.reference, submittedAt:report.submittedAt, submittedBy:report.submittedBy, requiresReturn:report.payload.materials.some(line=>line.unused>0), ...receiver.responses[report.reference]};
    const returned = submissions.find(item => item.kind === 'unused-return');
    if (returned) record.materialReturn = {reference:returned.reference, submissionReference:returned.reference, submittedAt:returned.submittedAt, submittedBy:returned.submittedBy, ...receiver.responses[returned.reference]};
    if (record.transfer && !record.transfer.receipt) {
      const sent = handoffs.find(item => item.kind === 'finished-goods' && item.source === record.transfer.reference && item.payload.revision === (record.revision || 0));
      record.transfer.status = sent ? 'Awaiting Inventory' : 'Prepared';
      if (sent) {
        record.transfer.submittedAt = sent.submittedAt;
        record.transfer.submittedBy = sent.submittedBy;
        record.transfer.submissionReference = sent.reference;
        const response = receiver.responses[sent.reference];
        if (response?.decision === 'Received') {
          record.transfer.status = 'Received';
          record.transfer.receipt = {reference:response.reference, quantity:record.transfer.quantity, receivedAt:response.receivedAt};
        }
      }
    }
  }
  return projected;
}
export function writeResultRecords(next) {
  try{if(!globalThis.localStorage)throw new Error('Unavailable');globalThis.localStorage.setItem(resultStorageKey,JSON.stringify({version:1,records:next}));}
  catch{throw new Error('Browser storage is unavailable. Results were not saved.');}
  records=structuredClone(next);
}
