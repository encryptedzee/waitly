import test from 'node:test';
import assert from 'node:assert/strict';
import {templates} from '../lib/templates.mjs';
test('templates are unique and only supported request flows are enabled',()=>{assert.equal(new Set(templates.map(t=>t.id)).size,templates.length);assert.deepEqual(templates.filter(t=>t.ready).map(t=>t.id),['custom','approval','attendance','task','milestones','survey','feedback','poll']);for(const t of templates.filter(t=>t.ready)){assert.equal(typeof t.name,'string');assert.equal(typeof t.instructions,'string');assert.equal(typeof t.group,'boolean')}});
