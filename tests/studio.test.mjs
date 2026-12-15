import test from 'node:test';import assert from 'node:assert/strict';import {studioRoute,examples,studioKinds,makeStudioDraft,studioPayload,validatePresentation,saveCatalogItem,blankProduct,productQuestions,MAX_PRODUCTS,PRODUCT_QUESTION} from '../lib/studio.mjs';import {validateCover} from '../lib/cover-policy.mjs';
import {catalogChoiceLabel,validateCatalogEdits} from '../lib/live-catalog.mjs';
import {analyzeSurvey,validateAnswers} from '../lib/surveys.mjs';
test('gallery examples use a real service and valid structured page',()=>{for(const e of examples){assert.ok(studioKinds.includes(e.kind));assert.deepEqual(studioRoute('studio/'+e.kind+'/'+e.id),{kind:e.kind,example:e.id});const d=makeStudioDraft(e.kind,e.id);d.deadline='2030-01-01T00:00:00Z';const b=studioPayload(e.kind,d,0);assert.equal(b.presentation.kind,e.kind);assert.equal(b.survey.outreach,false);assert.equal(b.presentation.cover,null);assert.equal(b.participants.length,0)}assert.equal(studioRoute('studio/offer/research-study'),null);assert.equal(studioRoute('manage=abc'),null)});
test('visual publishing validates products, styles and images; outreach explicitly opted in',()=>{const d=makeStudioDraft('offer','studio-shop');d.deadline='2030-01-01T00:00:00Z';d.relay=true;assert.equal(studioPayload('offer',d,0).survey.outreach,true);assert.throws(()=>studioPayload('offer',{...d,items:[]},0));assert.throws(()=>validatePresentation({...d,kind:'offer',theme:'bad'}));assert.throws(()=>validatePresentation({...d,kind:'offer',cover:'data:image/svg+xml,<svg/>'}));assert.throws(()=>validateCover('data:image/jpeg;base64,AAAA'));assert.doesNotThrow(()=>validateCover(null))});

test('multiple products save, edit, remove and publish as distinct cards with buyer choice',()=>{let items=[];for(let i=0;i<MAX_PRODUCTS;i++)items=saveCatalogItem(items,null,{...blankProduct(),name:'Product '+(i+1),price:'USD '+i});assert.equal(items.length,6);assert.throws(()=>saveCatalogItem(items,null,{...blankProduct(),name:'Extra'}));items=saveCatalogItem(items,1,{...items[1],name:'Updated second product'});assert.equal(items[0].name,'Product 1');assert.equal(items[1].name,'Updated second product');const d=makeStudioDraft('offer','studio-shop');const body=studioPayload('offer',{...d,items,deadline:'2030-01-01T00:00:00Z'},0);assert.equal(body.presentation.items.length,6);assert.equal(body.survey.questions[0].prompt,PRODUCT_QUESTION);assert.equal(body.survey.questions[0].options.length,6);assert.deepEqual(productQuestions(items,body.survey.questions),body.survey.questions);assert.equal(body.survey.questions[0].options[1],'2. Updated second product');const remaining=items.filter((_,i)=>i!==1);assert.equal(studioPayload('offer',{...d,items:remaining,deadline:'2030-01-01T00:00:00Z'},0).presentation.items.length,5);assert.equal(makeStudioDraft('offer').items.length,0)});
test('product photo policy rejects remote and oversized images',()=>{assert.throws(()=>saveCatalogItem([],null,{...blankProduct(),name:'Invalid',photo:'https://example.test/image.jpg'}));assert.throws(()=>saveCatalogItem([],null,{...blankProduct(),name:'Invalid',photo:'data:image/jpeg;base64,'+'A'.repeat(72004)}));});

test('all visual solutions support personalized detail sections',()=>{for(const e of examples){const d=makeStudioDraft(e.kind,e.id);d.deadline='2030-01-01T00:00:00Z';d.customFields=[{label:'Additional information',value:'Detailed information '.repeat(30).trim()}];assert.deepEqual(studioPayload(e.kind,d,0).presentation.customFields,d.customFields);}});

test('published catalog edits keep response values stable and change only display fields',()=>{
 const [original]=saveCatalogItem([],null,{...blankProduct(),name:'Original',affiliateUrl:'https://merchant.example/item'});
 const alternate={...blankProduct(),name:'Second'};
 const draft=makeStudioDraft('offer','studio-shop');
 const {presentation,survey}=studioPayload('offer',{...draft,items:[original,alternate],deadline:'2030-01-01T00:00:00Z'},0);
 const changes=[{index:0,name:' Renamed ',price:' USD 24 ',detail:' Current details '}];
 const edits=validateCatalogEdits(presentation,changes);
 assert.deepEqual(edits,[{index:0,name:'Renamed',price:'USD 24',detail:'Current details'}]);
 const catalog={...presentation,items:[{...presentation.items[0],...edits[0]},alternate]};
 const [choice]=survey.questions;
 const answer=choice.options[0];
 assert.equal(answer,'1. Original');
 assert.equal(catalogChoiceLabel(choice,0,catalog),'1. Renamed');
 assert.equal(catalogChoiceLabel(choice,1,catalog),'2. Second');
 assert.deepEqual(validateAnswers([choice],[answer]),[answer]);
 assert.equal(analyzeSurvey([choice],[{answers:[answer]}])[0].counts[0].count,1);
 assert.equal(presentation.items[0].affiliateUrl,'https://merchant.example/item');
 assert.throws(()=>validateCatalogEdits(presentation,[{...changes[0],affiliateUrl:'https://different.example/item'}]));
 assert.throws(()=>validateCatalogEdits(presentation,[{...changes[0],index:2}]));
 assert.throws(()=>validateCatalogEdits(presentation,[changes[0],changes[0]]));
 assert.throws(()=>validateCatalogEdits(presentation,[{...changes[0],price:'A'.repeat(61)}]));
});
