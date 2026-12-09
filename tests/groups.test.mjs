import test from 'node:test';
import assert from 'node:assert/strict';
import {validateParticipants,groupActions} from '../lib/outcomes.mjs';
test('group rules validate member count, mode, unique names',()=>{
 assert.deepEqual(validateParticipants({participants:[' A ','B']},'request'),['A','B']);
 assert.deepEqual(validateParticipants({},'progress'),[]);
 for(const participants of [['A'],['A','a'],['','B'],Array(21).fill('x')])assert.throws(()=>validateParticipants({participants},'request'));
 assert.throws(()=>validateParticipants({participants:['A','B']},'progress'));
});
test('completed and declined members cannot change their responses',()=>{
 assert.deepEqual(groupActions('in_progress','completed'),[]);
 assert.deepEqual(groupActions('in_progress','declined'),[]);
 assert.deepEqual(groupActions('in_progress','pending'),['in_progress','completed','declined']);
});
test('closed group blocks every participant action',()=>{
 for(const status of ['completed','declined','cancelled'])assert.deepEqual(groupActions(status,'pending'),[]);
});
