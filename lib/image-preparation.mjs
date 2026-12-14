// Browser-side raster preparation. Original photo size and encoded storage size are separate.
export const MAX_SOURCE_IMAGE_BYTES=20*1024*1024;
export const SOURCE_IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
export function imageSourceError(file){
 if(!file||!SOURCE_IMAGE_TYPES.includes(file.type))return 'Choose a JPEG, PNG or WebP image.';
 if(file.size<1||file.size>MAX_SOURCE_IMAGE_BYTES)return 'Choose a photo up to 20 MB.';
 return null;
}
export function imageDimensions(width,height,maxDimension){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width*height>64000000)throw Error('This photo has too many pixels. Choose a smaller photo.');
 const ratio=Math.min(1,maxDimension/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
}
export async function prepareImage(file,{limit,dimension=1200}){
 const issue=imageSourceError(file);if(issue)throw Error(issue);
 if(!Number.isSafeInteger(limit)||limit<1500)throw Error('There is not enough space for another photo. Remove an existing image first.');
 let img,release=()=>{};
 try{
  try{img=await createImageBitmap(file);release=()=>img.close()}catch{
   const url=URL.createObjectURL(file);release=()=>URL.revokeObjectURL(url);
   img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('This image could not be opened.'));img.src=url});
  }
  const w=img.width,h=img.height;imageDimensions(w,h,dimension);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Photo processing unavailable.');
  let previous='';
  for(const factor of [1,.85,.7,.55,.42,.32,.24,.18,.12,.08]){
   const size=imageDimensions(w,h,Math.max(64,Math.round(dimension*factor))),key=size.width+'x'+size.height;if(key===previous)continue;previous=key;
   canvas.width=size.width;canvas.height=size.height;ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height);ctx.drawImage(img,0,0,size.width,size.height);
   for(const quality of [.9,.78,.64,.5,.38,.26,.16]){
    const data=canvas.toDataURL('image/jpeg',quality);
    if(data.startsWith('data:image/jpeg;base64,')&&data.length<=limit)return data;
   }
  }
  throw Error('The photo could not fit the available page storage. Remove another photo or choose a smaller image.');
 }finally{release()}
}
export async function prepareAttachmentPhoto(file,maxBytes,force=false){
 if(file.size<=maxBytes&&!force)return file;
 const data=await prepareImage(file,{limit:Math.floor(maxBytes/3)*4,dimension:2200});
 const blob=await (await fetch(data)).blob();
 if(blob.size>maxBytes)throw Error('Photo could not be reduced to the upload limit.');
 return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
}
