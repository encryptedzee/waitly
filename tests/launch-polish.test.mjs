import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('studio separates preview and publish, retains approval and paid access guards',()=>{const s=read('app/collection-studio.js');assert.match(s,/\['Details','Questions','Audience','Preview','Publish'\]/);assert.match(s,/stage===3&&<aside/);assert.match(s,/hidden=\{stage!==4\}/);assert.match(s,/plusRequired\|\|lock.current\|\|processing\|\|productEdit\|\|!reviewed/);assert.match(s,/role="status"/)});
test('public pricing no longer advertises a discount',()=>{assert.doesNotMatch(read('app/page.js'),/\$2\.98/);assert.match(read('app/plans.js'),/polarCheckoutAvailable/)});
test('share controls preserve existing destinations and motion respects user preferences',()=>{const s=read('app/share-channels.js');for(const k of ['whatsapp','telegram','email','sms'])assert.ok(s.includes('href={d.'+k+'}'));assert.match(s,/onClick=\{onCopy\}/);assert.match(read('app/launch-polish.css'),/prefers-reduced-motion:reduce/)});
