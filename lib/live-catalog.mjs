import {catalogKind} from './affiliate.mjs';
import {PRODUCT_QUESTION,validatePresentation} from './studio.mjs';

export function validateCatalogEdits(presentation,products){
 if(!catalogKind(presentation?.kind)||!Array.isArray(presentation.items))throw Error('This link has no editable products.');
 if(!Array.isArray(products)||!products.length||products.length>presentation.items.length)throw Error('Choose products to edit.');
 const indexes=new Set();
 const items=[...presentation.items];
 for(const product of products){
  const index=product?.index;
  if(!Number.isInteger(index)||index<0||index>=items.length||indexes.has(index))throw Error('Choose distinct existing products.');
  if(Object.keys(product).sort().join(',')!=='detail,index,name,price')throw Error('Only product names, prices, and details can be edited here.');
  indexes.add(index);
  items[index]={...items[index],name:product.name,price:product.price,detail:product.detail};
 }
 const {items:validated}=validatePresentation({...presentation,items});
 return [...indexes].map(index=>{
  const {name,price,detail}=validated[index];
  return {index,name,price,detail};
 });
}

export function catalogChoiceLabel(question,index,presentation){
 const value=question.options[index],item=presentation?.items?.[index];
 if(!catalogKind(presentation?.kind)||question.prompt!==PRODUCT_QUESTION||!item?.name||!value?.startsWith((index+1)+'. '))return value;
 return (index+1)+'. '+item.name;
}
