import test from 'node:test';
import assert from 'node:assert/strict';
import {csvCell,surveyResponseCsv} from '../lib/survey-export.mjs';
test('CSV safely quotes commas, quotes, newlines and formula-like answers',()=>{
 assert.equal(csvCell('a,"b"'),'"a,""b"""');
 assert.equal(csvCell('one\ntwo'),'"one\ntwo"');
 for(const v of ['=1+1',' +1','-2','@SUM(A1)','\t=2','\rtext','\uff1d2'])assert.equal(csvCell(v),'"\''+v+'"');
 assert.equal(csvCell('ordinary response'),'"ordinary response"');
});
test('export includes only owner-visible columns, not internal identifiers',()=>{
 const csv=surveyResponseCsv([{prompt:'Your name'}],[{answers:['Mia'],created_at:'2026-12-13T12:00:00Z',member_name:null,relayed:true,response_hash:'never export',owner_uid:'private'}]);
 assert.match(csv,/Response number/);
 assert.match(csv,/2026-12-13T12:00:00.000Z/);
 assert.match(csv,/"Yes","Mia"/);
 assert.doesNotMatch(csv,/never export|owner_uid|private/);
 assert.throws(()=>surveyResponseCsv([{prompt:'x'}],[{answers:[]}]));
 assert.throws(()=>surveyResponseCsv([{prompt:'x'}],Array.from({length:201},()=>({answers:['x']}))));
});
test('empty collection exports a header and no fictitious responses',()=>{const csv=surveyResponseCsv([{prompt:'Choice'}],[]);assert.equal(csv.split('\r\n').length,2);assert.match(csv,/"Choice"/)});
