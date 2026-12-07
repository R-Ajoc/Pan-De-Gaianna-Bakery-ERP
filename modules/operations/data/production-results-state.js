import { createResultSeed } from './production-result-seed.js';

export const resultStorageKey='pan-de-gaianna.operations.results.v1';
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
  return structuredClone(records);
}
export function writeResultRecords(next) {
  try{if(!globalThis.localStorage)throw new Error('Unavailable');globalThis.localStorage.setItem(resultStorageKey,JSON.stringify({version:1,records:next}));}
  catch{throw new Error('Browser storage is unavailable. Results were not saved.');}
  records=structuredClone(next);
}
