import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionOpen} from '../lib/surveys.mjs';
test('collection availability rejects closed, expired, and invalid records',()=>{
 const now=Date.parse('2026-12-13T12:00:00Z'),deadline='2026-12-14T12:00:00Z';
 for(const status of ['pending','in_progress'])assert.equal(collectionOpen(status,null,deadline,now),true);
 for(const status of ['completed','cancelled','declined','unknown'])assert.equal(collectionOpen(status,null,deadline,now),false);
 assert.equal(collectionOpen('pending','2026-12-12T12:00:00Z',deadline,now),false);
 assert.equal(collectionOpen('pending',null,deadline,Date.parse(deadline)),false);
 assert.equal(collectionOpen('pending',null,'invalid',now),false);
 assert.equal(collectionOpen('pending',null,deadline,NaN),false);
 assert.equal(collectionOpen('pending',null,new Date(deadline),now),true);
});
