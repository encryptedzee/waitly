// Static, clearly illustrative templates are not uploaded photos.
export const PRODUCT_ILLUSTRATIONS=Object.freeze(['product','headphones']);
export function validateProductIllustration(value){
 if(value==null)return null;
 if(!PRODUCT_ILLUSTRATIONS.includes(value))throw Error('Choose a supported product illustration.');
 return value;
}
