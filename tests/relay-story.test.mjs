import test from 'node:test';import assert from 'node:assert/strict';import {relayStory,relayStoryMetrics,relayStoryActors} from '../lib/relay-story.mjs';
test('example follows one collection through direct and referred browser responses',()=>{
 assert.deepEqual(relayStory.map(s=>s.id),['share','relay','result']);
 assert.deepEqual(relayStory.map(s=>s.counts),[[0,0,0,0],[1,0,1,0],[2,1,2,1]]);
 assert.equal(relayStoryMetrics.length,4);assert.equal(relayStoryActors.length,3);
 for(const s of relayStory){assert.equal(s.nodes.length,3);const [visits,referred,responses,relay]=s.counts;assert.ok(referred<=visits&&responses<=visits&&relay<=referred&&relay<=responses)}
 assert.match(relayStory[1].detail,/same collection/);assert.match(relayStory[2].detail,/owner sees both answers/);
});
