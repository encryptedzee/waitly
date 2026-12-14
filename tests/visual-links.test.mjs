import test from 'node:test';import assert from 'node:assert/strict';
import {responseActionAvailable,actionLabel,validateVisualOptions,visualShareUrl,previewDescription,resolveVisualOrigin,isExplicitPublicVisual} from '../lib/visual-links.mjs';
import {makeStudioDraft,studioPayload} from '../lib/studio.mjs';
const id='a1111111-b222-4333-8444-c55555555555',origin='https://waitly.example';
test('public previews are explicit, and private links remain unchanged',()=>{assert.deepEqual(validateVisualOptions({}),{});assert.equal(visualShareUrl(origin,{id,guest:'private',reusable:true}),origin+'/#o=private');assert.equal(visualShareUrl(origin,{id,guest:'private',publicPreview:true,reusable:true}),origin+'/v/'+id)});
test('external CTA allows HTTPS only, no credentials',()=>{for(const value of ['javascript:alert(1)','http://example.org','https://a:b@example.org','https://localhost'])assert.throws(()=>validateVisualOptions({actionUrl:value}));assert.equal(validateVisualOptions({actionUrl:'https://example.org/register'}).actionUrl,'https://example.org/register')});
test('event registration compiles to existing response engine',()=>{const d=makeStudioDraft('event','innovation-workshop');d.deadline='2099-01-01T00:00:00Z';d.publicPreview=true;const body=studioPayload('event',d);assert.equal(body.presentation.kind,'event');assert.equal(body.presentation.publicPreview,true);assert.equal(body.survey.questions.length,3);assert.equal(actionLabel('event'),'Register now')});
test('social preview description bounded',()=>assert.equal(previewDescription('x'.repeat(200)).length,180));

test('social metadata resolves to the correct configured environment',()=>{
 assert.equal(resolveVisualOrigin({VERCEL_ENV:'preview',WAITLY_PREVIEW_ORIGIN:'https://preview.example',WAITLY_PUBLIC_ORIGIN:'https://production.example'}),'https://preview.example');
 assert.equal(resolveVisualOrigin({VERCEL_ENV:'production',WAITLY_PREVIEW_ORIGIN:'https://waitly-busy15.vercel.app'}),'https://waitly-busy15.vercel.app');
 assert.equal(resolveVisualOrigin({VERCEL_ENV:'production',WAITLY_PUBLIC_ORIGIN:'https://www.example.com/'}),'https://www.example.com');
 assert.equal(resolveVisualOrigin({WAITLY_PUBLIC_ORIGIN:'https://u:p@example.com'}),'https://waitly-busy15.vercel.app');
});

test('public metadata requires opt-in in both presentation and authenticated share vault',()=>{
 const presentation={publicPreview:true},share={id,publicPreview:true,reusable:true};
 assert.equal(isExplicitPublicVisual(id,presentation,share),true);
 for(const x of [null,{}, {...share,publicPreview:false},{...share,reusable:false},{...share,id:'different'}])assert.equal(isExplicitPublicVisual(id,presentation,x),false);
 assert.equal(isExplicitPublicVisual(id,{},share),false);
 assert.equal(isExplicitPublicVisual('invalid',presentation,{...share,id:'invalid'}),false);
});

test('response CTA only appears after confirmed unsubmitted status for this link',()=>{const survey={open:true},link='test-link',state={link,ready:true,done:false};assert.equal(responseActionAvailable(survey,state,link),true);for(const s of [null,{...state,ready:false},{...state,done:true},{...state,link:'other'}])assert.equal(responseActionAvailable(survey,s,link),false);assert.equal(responseActionAvailable({open:false},state,link),false);assert.equal(responseActionAvailable({open:true,submitted:true},state,link),false)});
