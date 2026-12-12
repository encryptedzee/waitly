import test from 'node:test';import assert from 'node:assert/strict';
import {teamRequest,teamReleased} from '../lib/team-policy.mjs';
const teamId='00000000-0000-4000-8000-000000000001';
test('team routes are closed and do not accept caller identity or paid entitlement',()=>{assert.equal(teamReleased,false);assert.deepEqual(teamRequest({action:'list'}),{action:'list'});assert.throws(()=>teamRequest({action:'list',ownerUid:'neon:other'}));assert.throws(()=>teamRequest({action:'invite',teamId,email:'a@example.test',role:'owner'}));assert.equal(teamRequest({action:'invite',teamId,email:'a@example.test',role:'viewer'}).role,'viewer');assert.throws(()=>teamRequest({action:'task',teamId,title:'Test',assignee:'neon:member',dueDate:'2026-02-30'}));});
