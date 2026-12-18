import test from 'node:test';
import assert from 'node:assert/strict';
import {makeStudioDraft,studioPayload,validateQuestionPhotos,validateQuestionPhotoAlignment,validatePresentation,mediaLength,PRODUCT_QUESTION} from '../lib/studio.mjs';
import {validatePresentationMedia} from '../lib/cover-policy.mjs';
import {collectionLimits,imageCount,enforceImageLimit} from '../lib/collection-limits.mjs';
import {responsePage,checkedResponse} from '../lib/compact-creation.mjs';
const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AD//Z';
const q=(prompt,image=null)=>({prompt,type:'text',options:[],photo:image});
const draft=(kind,example)=>({...makeStudioDraft(kind,example),deadline:'2030-01-01T00:00:00Z'});
test('ten-question survey retains per-question images independently of immutable answers',()=>{
 const questions=Array.from({length:10},(_,i)=>q('Question '+(i+1),i===1||i===9?photo:null));
 const {presentation,survey}=studioPayload('survey',{...draft('survey','research-study'),questions},0);
 assert.deepEqual(presentation.questionPhotos,[{index:1,photo},{index:9,photo}]);
 assert.ok(survey.questions.every(question=>!Object.hasOwn(question,'photo')));
 assert.doesNotThrow(()=>validatePresentationMedia(presentation));
 assert.deepEqual(checkedResponse(survey.questions,questions.map(()=> 'Yes')),questions.map(()=> 'Yes'));
 assert.equal(imageCount(presentation),2);
});
test('catalog selection offsets attachment indexes correctly',()=>{
 const d=draft('offer','studio-shop');
 const {presentation,survey}=studioPayload('offer',{...d,items:[...d.items,{name:'Second',price:'',detail:'',photo:null}],questions:[q('Which color?',photo),q('Your message')]},0);
 assert.equal(survey.questions[0].prompt,PRODUCT_QUESTION);
 assert.deepEqual(presentation.questionPhotos,[{index:1,photo}]);
 assert.equal(survey.questions[1].prompt,'Which color?');
 assert.doesNotThrow(()=>validateQuestionPhotoAlignment(presentation,survey.questions));
});
test('valid reorder and removal preserve attachment ownership, absent legacy attachments stay absent',()=>{
 const d=draft('survey','research-study');
 const original=[q('Question A',photo),q('Question B')];
 const reordered=studioPayload('survey',{...d,questions:[original[1],original[0]]},0);
 assert.equal(reordered.presentation.questionPhotos[0].index,1);
 const removed=studioPayload('survey',{...d,questions:[original[1]]},0);
 assert.equal(removed.presentation.questionPhotos,undefined);
 assert.deepEqual(validatePresentation(removed.presentation),removed.presentation);
});
test('images reject invalid indexes, duplicate associations, invalid JPEG and remote URLs',()=>{
 for(const value of [[{index:10,photo}],[{index:-1,photo}],[{index:0,photo},{index:0,photo}],[{index:0,photo:null}],[{index:0,photo:'https://example.com/photo.jpg'}],[{index:0,photo:'data:image/jpeg;base64,'+'A'.repeat(72000)}]]) assert.throws(()=>validateQuestionPhotos(value));
 assert.throws(()=>validateQuestionPhotoAlignment({questionPhotos:[{index:1,photo}]},[q('Only one')]));
 assert.throws(()=>validatePresentationMedia({cover:null,items:[],questionPhotos:[{index:0,photo:'data:image/jpeg;base64,AAAA'}]}));
});
test('question photos count toward existing combined image and media limits',()=>{
 const d={cover:photo,items:[{photo}],questions:[q('A',photo),q('B',photo),q('C',photo),q('D',photo)]};
 assert.equal(imageCount(d),6);
 assert.throws(()=>enforceImageLimit(d,null));
 const plus={status:'active',subscriptionStatus:'active',plan:'plus',expiresAt:'2100-01-01'};
 assert.equal(collectionLimits(plus).images,8);
 assert.doesNotThrow(()=>enforceImageLimit(d,plus));
 assert.equal(mediaLength(d.items,d.cover,null, d.questions),photo.length*6);
});
test('short and long collections support sequential navigation without changing legacy default',()=>{
 const questions=[q('Question A'),q('Question B'),q('Question C')];
 assert.deepEqual(responsePage(questions,0,true),{short:false,current:0,indices:[0],last:false});
 assert.deepEqual(responsePage(questions,2,true),{short:false,current:2,indices:[2],last:true});
 assert.deepEqual(responsePage(questions,0),{short:true,current:0,indices:[0,1,2],last:true});
});

test('contextual file input is explicitly hidden despite inherited input styles',async()=>{
 const {readFileSync}=await import('node:fs');
 const css=readFileSync(new URL('../app/conversation-studio.css',import.meta.url),'utf8');
 assert.match(css,/input\[type="file"\]\[hidden\][^{]*\{display:none!important\}/);
});
