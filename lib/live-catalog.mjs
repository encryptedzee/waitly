import {catalogKind} from './affiliate.mjs';
import {PRODUCT_QUESTION,validatePresentation} from './studio.mjs';
import {validatePresentationMedia} from './cover-policy.mjs';
import {enforceImageLimit} from './collection-limits.mjs';

export function validateCatalogEdits(presentation,products,access){
 if(!catalogKind(presentation?.kind)||!Array.isArray(presentation.items))throw Error('This link has no editable products.');
 if(!Array.isArray(products)||!products.length||products.length>presentation.items.length)throw Error('Choose products to edit.');
 const indexes=new Set();
 const items=[...presentation.items];
 for(const product of products){
  const index=product?.index;
  if(!Number.isInteger(index)||index<0||index>=items.length||indexes.has(index))throw Error('Choose distinct existing products.');
  const keys=Object.keys(product);
  if(!['detail','index','name','price'].every(key=>keys.includes(key))||keys.some(key=>!['detail','index','name','price','photo','illustration'].includes(key)))throw Error('Only product names, prices, details, photos and illustrations can be edited here.');
  if(Object.hasOwn(product,'photo')&&product.photo!==null&&typeof product.photo!=='string')throw Error('Invalid product photo.');
  indexes.add(index);
  items[index]={...items[index],name:product.name,price:product.price,detail:product.detail,...(Object.hasOwn(product,'photo')?{photo:product.photo}:{}),...(Object.hasOwn(product,'illustration')?{illustration:product.illustration}:{})};
 }
 const evaluated=validatePresentation({...presentation,items});
 if(products.some(product=>Object.hasOwn(product,'photo'))){validatePresentationMedia(evaluated);enforceImageLimit(evaluated,access)}
 const validated=evaluated.items;
 return [...indexes].map(index=>{
  const {name,price,detail}=validated[index];
  return {index,name,price,detail,...(Object.hasOwn(products.find(product=>product.index===index),'photo')?{photo:validated[index].photo}:{}),...(Object.hasOwn(products.find(product=>product.index===index),'illustration')?{illustration:validated[index].illustration??null}:{})};
 });
}

export function catalogChoiceLabel(question,index,presentation){
 const value=question.options[index],item=presentation?.items?.[index];
 if(!catalogKind(presentation?.kind)||question.prompt!==PRODUCT_QUESTION||!item?.name||!value?.startsWith((index+1)+'. '))return value;
 return (index+1)+'. '+item.name;
}
