import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryPreview} from '../lib/catalog-gallery.mjs';
import {validateCatalogEdits} from '../lib/live-catalog.mjs';
import {makeStudioDraft,studioPayload} from '../lib/studio.mjs';
import {isNewVisualRecord,visualVersion} from '../lib/live-visual.mjs';
const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AD//Z';
const draft=photos=>{
 const d=makeStudioDraft('offer','studio-shop');
 return studioPayload('offer',{...d,deadline:'2030-01-01T00:00:00Z',items:photos.map((photo,i)=>({name:'Product '+i,price:'',detail:'',photo}))},0).presentation;
};
test('compact gallery limits visible cards but preserves all product order and count',()=>{
 for(let n=0;n<=8;n++){const items=Array.from({length:n},(_,i)=>i);const {visible,more}=galleryPreview(items);assert.deepEqual(visible,items.slice(0,4));assert.equal(more,Math.max(0,n-4));assert.equal(visible.length+more,n)}
});
test('catalog replacement adds bounded photo metadata without changing product identities',()=>{
 const p=draft([null,photo]);
 const e=validateCatalogEdits(p,[{index:0,name:'Product 0',price:'',detail:'',photo}]);
 assert.deepEqual(e,[{index:0,name:'Product 0',price:'',detail:'',photo}]);
 assert.equal(p.items[0].photo,null);
 assert.deepEqual(validateCatalogEdits(p,[{index:1,name:'Product 1',price:'',detail:'',photo:null}]),[{index:1,name:'Product 1',price:'',detail:'',photo:null}]);
});
test('live edits enforce image validity, plan limits and restricted fields',()=>{
 const p=draft([photo,photo,photo,photo,photo,null]);
 const edit={index:5,name:'Product 5',price:'',detail:'',photo};
 assert.throws(()=>validateCatalogEdits(p,[edit]),/plan includes/);
 const access={status:'active',subscriptionStatus:'active',plan:'plus',expiresAt:'2100-01-01'};
 assert.doesNotThrow(()=>validateCatalogEdits(p,[edit],access));
 assert.throws(()=>validateCatalogEdits(p,[{...edit,photo:'data:image/jpeg;base64,AAAA'}],access));
 assert.throws(()=>validateCatalogEdits(p,[{...edit,photo:'https://example.test/a.jpg'}],access));
 assert.throws(()=>validateCatalogEdits(p,[{...edit,affiliateUrl:'https://example.test'}],access));
});
test('same-link revisions accept newer exact timestamps only and reject other outcomes',()=>{
 const rec=(id,version)=>({outcome:{id,content_version:version}});
 const a=rec('original','2026-12-18T12:00:00.123001Z'),b=rec('original','2026-12-18T12:00:00.123002Z');
 assert.equal(visualVersion(a),'2026-12-18T12:00:00.123001Z');
 assert.ok(isNewVisualRecord(a,b));assert.ok(!isNewVisualRecord(b,a));assert.ok(!isNewVisualRecord(a,a));
 assert.ok(!isNewVisualRecord(a,rec('other',visualVersion(b))));
});
test('built-in visual can be added to the pictureless product without altering five uploads or bypassing upload allowances',()=>{
 const p=draft([photo,photo,photo,photo,photo,null]);
 const e=validateCatalogEdits(p,[{index:5,name:'Product 5',price:'',detail:'',illustration:'headphones'}]);
 assert.deepEqual(e,[{index:5,name:'Product 5',price:'',detail:'',illustration:'headphones'}]);
 assert.equal(p.items.filter(item=>item.photo).length,5);
 assert.throws(()=>validateCatalogEdits(p,[{index:5,name:'Product 5',price:'',detail:'',illustration:'https://example.test'}]));
});
