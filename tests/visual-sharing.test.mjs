import test from 'node:test';import assert from 'node:assert/strict';
import {canManageVisualSharing,prepareVisualSharing} from '../lib/visual-sharing.mjs';
import {makeStudioDraft,studioPayload} from '../lib/studio.mjs';
import {isExplicitPublicVisual,visualShareUrl} from '../lib/visual-links.mjs';
const id='a1111111-b222-4333-8444-c55555555555',guest='a'.repeat(43),origin='https://waitly.example';
const row={id,completion_rule:'single',status:'pending'},d=makeStudioDraft('event','innovation-workshop');
d.deadline='2099-01-01T00:00:00Z';
const body=studioPayload('event',d,0),shares={guest,reusable:true,assistantFingerprint:'receipt'},input={row,presentation:body.presentation,shares,survey:body.survey};
test('existing reusable visual collection can switch modes without replacing recipient token',()=>{
 const next=prepareVisualSharing({...input,enabled:true,confirmed:true});
 assert.equal(isExplicitPublicVisual(id,next.presentation,next.shares),true);assert.equal(next.shares.guest,guest);assert.equal(next.shares.assistantFingerprint,'receipt');assert.equal(visualShareUrl(origin,next.shares),origin+'/v/'+id);
 const back=prepareVisualSharing({...input,...next,enabled:false});assert.equal(isExplicitPublicVisual(id,back.presentation,back.shares),false);assert.equal(visualShareUrl(origin,back.shares),origin+'/#o='+guest);assert.equal(back.shares.assistantFingerprint,'receipt');assert.equal(shares.publicPreview,undefined);
});
test('public exposure requires explicit approval and excludes named, cancelled, and nonvisual records',()=>{
 assert.throws(()=>prepareVisualSharing({...input,enabled:true}));assert.throws(()=>prepareVisualSharing({...input,enabled:'true',confirmed:true}));
 for(const patch of [{row:{...row,completion_rule:'all'}},{row:{...row,status:'cancelled'}},{shares:{guest}},{shares:{...shares,participants:[]}},{shares:{...shares,id:'other'}},{presentation:null},{survey:null}]){const x={...input,...patch};assert.equal(canManageVisualSharing(x.row,x.presentation,x.shares,x.survey),false);assert.throws(()=>prepareVisualSharing({...x,enabled:true,confirmed:true}))}
});
