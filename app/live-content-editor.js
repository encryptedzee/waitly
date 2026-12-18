'use client';
import {useRef,useState} from 'react';
import {prepareImage} from '../lib/image-preparation.mjs';
import {MEDIA_BUDGET} from '../lib/media-budget.mjs';

const activeStatuses = new Set(['pending','in_progress']);
const formatTime = value => new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});

function localDeadline(value){
 const date=new Date(value);
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

function CatalogChanges({previous,products}){
 return <>{products.map((product,index)=>{
  const old=previous[index];
  const changes=[['Name','name'],['Price','price'],['Details','detail']].filter(([,key])=>old?.[key]!==product[key]);
  if(!changes.length&&!product.photoChange&&!product.illustrationChange)return null;
  return <div key={index}><h4>Product {index+1} · {product.name}</h4>
   {product.photoChange&&<p className="fine">Product photo {product.photoChange}.</p>}{product.illustrationChange&&<p className="fine">Product illustration {product.illustrationChange}.</p>}<dl>{changes.map(([label,key])=><div key={key}>
    <dt>Previous {label.toLowerCase()}</dt><dd className="survey-option-text">{old?.[key]||'None'}</dd>
    <dt>Published {label.toLowerCase()}</dt><dd className="survey-option-text">{product[key]||'None'}</dd>
   </div>)}</dl>
  </div>;
 })}</>;
}

export default function LiveContentEditor({outcome,history,deadlineEditable,catalogItems,onSave,busy}){
 const [draft,setDraft]=useState(null);
 const [catalog,setCatalog]=useState(null);
 const [message,setMessage]=useState('');
 const [saving,setSaving]=useState(false);
 const locked=useRef(false),photoInput=useRef(null);
 const [photoBusy,setPhotoBusy]=useState(false),[photoError,setPhotoError]=useState('');
 const active=activeStatuses.has(outcome.status);
 const version=outcome.content_version||outcome.updated_at;
 const editing=draft||catalog;
 const changed=editing&&editing.version!==version;
 const [deadlineError,setDeadlineError]=useState('');

 if(!active&&!history?.length)return null;

 function open(){
  setMessage('');
  setDeadlineError('');
  setDraft({title:outcome.title,description:outcome.description||'',deadline:localDeadline(outcome.deadline),version});
 }

 function openCatalog(){
  setMessage('');
  setPhotoError('');
  setCatalog({version,selected:0,items:catalogItems.map(({name,price,detail,photo,illustration})=>({name,price,detail,photo:photo??null,illustration:illustration??null}))});
 }

 async function save(fields,action,finish,confirmation){
  locked.current=true;
  setSaving(true);
  try{
   if(await onSave(fields,action)){
    finish(null);
    setMessage(confirmation);
   }
  }finally{
   locked.current=false;
   setSaving(false);
  }
 }

 async function submitCatalog(event){
  event.preventDefault();
  if(locked.current||photoBusy||busy||changed||!active||!catalogItems)return;
  const products=catalog.items.flatMap((product,index)=>{
   const current=catalogItems[index];
   if(!current)return [];
   const changedPhoto=(current.photo??null)!==product.photo;
   const changedIllustration=(current.illustration??null)!==product.illustration;
   const {photo,illustration,...details}=product;
   return changedPhoto||changedIllustration||['name','price','detail'].some(key=>current[key]!==product[key])
    ?[{index,...details,...(changedPhoto?{photo}:{}),...(changedIllustration?{illustration}:{})}]:[];
  });
  if(!products.length){setCatalog(null);return}
  await save({updatedAt:catalog.version,products},'manage_edit_catalog',setCatalog,'Product changes saved.');
 }

 function changePhoto(photo,index=catalog.selected){setPhotoError('');setCatalog(old=>old?{...old,items:old.items.map((item,i)=>i===index?{...item,photo}:item)}:old)}
 async function uploadPhoto(event){
  const file=event.target.files?.[0];event.target.value='';if(!file||photoBusy||saving)return;
  const index=catalog.selected;setPhotoBusy(true);setPhotoError('');
  try{changePhoto(await prepareImage(file,{limit:MEDIA_BUDGET.product,dimension:MEDIA_BUDGET.productDimension}),index)}
  catch(e){setPhotoError(e.message)}finally{setPhotoBusy(false)}
 }
 async function submit(event){
  event.preventDefault();
  if(locked.current||busy||changed||!active)return;
  setDeadlineError('');
  const fields={title:draft.title,description:draft.description,updatedAt:draft.version};
  if(deadlineEditable&&draft.deadline!==localDeadline(outcome.deadline)){
   const time=new Date(draft.deadline);
   if(!Number.isFinite(time.getTime())||time.getTime()<=Date.now()){
    setDeadlineError('Choose a future deadline.');
    return;
   }
   fields.deadline=time.toISOString();
  }
  await save(fields,'manage_edit_content',setDraft,'Link content saved.');
 }

 return <section className="panel" aria-label="Live content">
  <div className="split">
   <div><h2>Live content</h2><p className="fine">Update the title, description{deadlineEditable?', or deadline':''} on the existing link.</p></div>
   {active&&!editing&&<div className="buttons">
    <button type="button" className="button secondary small" disabled={busy} onClick={open}>Edit content</button>
    {!!catalogItems?.length&&<button type="button" className="button secondary small" disabled={busy} onClick={openCatalog}>Edit products</button>}
   </div>}
  </div>
  {message&&<p className="fine" role="status">{message}</p>}
  {draft&&<form onSubmit={submit}>
   <fieldset disabled={saving||busy}>
    <label>Title<input required maxLength={120} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
    <label>Description<textarea rows={4} maxLength={2000} value={draft.description} onChange={event=>setDraft({...draft,description:event.target.value})}/></label>
    {deadlineEditable&&<><label>Deadline (local time)<input type="datetime-local" required value={draft.deadline} onChange={event=>{setDeadlineError('');setDraft({...draft,deadline:event.target.value})}}/></label><p className="fine">A new deadline can reopen a collection that closed when its previous deadline passed. Existing responses stay on the link.</p></>}
    {deadlineError&&<p className="error" role="alert">{deadlineError}</p>}
    {changed&&<p className="fine" role="status">The link changed while this editor was open. Cancel and reopen the editor to work from the current version.</p>}
    <div className="buttons">
     <button type="submit" className="button small" disabled={changed||!active}>{saving?'Saving…':'Publish changes'}</button>
     <button type="button" className="button secondary small" onClick={()=>setDraft(null)}>Cancel</button>
    </div>
   </fieldset>
  </form>}
  {catalog&&<form className="ft-product-journey" onSubmit={submitCatalog}>
   <fieldset disabled={saving||busy||photoBusy}>
    <label>Product<select value={catalog.selected} onChange={event=>setCatalog({...catalog,selected:Number(event.target.value)})}>
     {catalogItems?.map((item,index)=><option key={index} value={index}>{index+1}. {item.name}</option>)}
    </select></label>
    {[['name','Product name',100],['price','Displayed price',60],['detail','Product details',4000]].map(([key,label,max])=>{
     const value=catalog.items[catalog.selected][key];
     const change=event=>setCatalog({...catalog,items:catalog.items.map((item,index)=>index===catalog.selected?{...item,[key]:event.target.value}:item)});
     return <label key={key}>{label}{key==='detail'
      ?<textarea rows={3} maxLength={max} value={value} onChange={change}/>
      :<input required={key==='name'} maxLength={max} value={value} onChange={change}/>}</label>;
    })}
    <div className="ft-live-photo-tools">
     {catalog.items[catalog.selected].photo&&<img className="ft-live-photo-preview" src={catalog.items[catalog.selected].photo} alt="Draft product photo"/>}
     <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={uploadPhoto}/>
     <div className="buttons"><button type="button" className="button secondary small" onClick={()=>photoInput.current?.click()}>{photoBusy?'Preparing photo…':catalog.items[catalog.selected].photo?'Replace photo':'Add photo'}</button>{catalog.items[catalog.selected].photo&&<button type="button" className="text-button" onClick={()=>changePhoto(null)}>Remove photo</button>}</div>
     <details><summary>Use an existing catalog photo</summary><div className="ft-live-reuse">{catalogItems.map((item,index)=>item.photo&&index!==catalog.selected?<button type="button" key={index} aria-label={'Use photo from product '+(index+1)} onClick={()=>changePhoto(item.photo)}><img src={item.photo} alt=""/><span>Product {index+1}</span></button>:null)}</div></details>
     {photoError&&<p className="error" role="alert">{photoError}</p>}
     {!catalog.items[catalog.selected].photo&&<label>Built-in illustration (optional)<select value={catalog.items[catalog.selected].illustration||''} onChange={event=>{const illustration=event.target.value||null;setCatalog(old=>({...old,items:old.items.map((item,i)=>i===old.selected?{...item,illustration}:item)}))}}><option value="">No illustration</option><option value="product">Product illustration</option><option value="headphones">Headphones illustration</option></select></label>}
     <p className="fine">Illustrations are examples, not product photographs. Publish to update the same link. Existing responses and product positions are retained.</p>
    </div>
    {changed&&<p className="fine" role="status">The link changed while this editor was open. Cancel and reopen it to edit the current catalog.</p>}
    <div className="buttons">
     <button type="submit" className="button small" disabled={changed||!active||!catalogItems}>{saving?'Saving…':'Publish product changes'}</button>
     <button type="button" className="button secondary small" onClick={()=>setCatalog(null)}>Cancel</button>
    </div>
   </fieldset>
  </form>}
  {history&&<details>
   <summary>Version history</summary>
   {!history.length?<p className="fine">New edits appear here after they are published.</p>:<>
    <p className="fine">Showing up to 10 recent edits. Only you can view this history.</p>
    <ul>{history.map(edit=><li key={edit.id}>
     <details>
      <summary><time dateTime={edit.created_at}>{formatTime(edit.created_at)}</time> · {edit.products?'Products':edit.previous_file||edit.file?'Supporting document':edit.title}</summary>
      {edit.products&&edit.previous_products?<CatalogChanges previous={edit.previous_products} products={edit.products}/>:edit.previous_file||edit.file
       ?<dl><dt>Previous document</dt><dd>{edit.previous_file||'None'}</dd><dt>Published document</dt><dd>{edit.file||'None'}</dd></dl>:<dl>
       <dt>Previous title</dt><dd>{edit.previous_title}</dd>
       <dt>Previous description</dt><dd className="description">{edit.previous_description||'No description'}</dd>
       <dt>Published title</dt><dd>{edit.title}</dd>
       <dt>Published description</dt><dd className="description">{edit.description||'No description'}</dd>
       {edit.previous_deadline&&edit.deadline&&edit.previous_deadline!==edit.deadline&&<>
        <dt>Previous deadline</dt><dd>{formatTime(edit.previous_deadline)}</dd>
        <dt>Published deadline</dt><dd>{formatTime(edit.deadline)}</dd>
       </>}
      </dl>}
     </details>
    </li>)}</ul>
   </>}
  </details>}
 </section>;
}
