export const GALLERY_PREVIEW_COUNT=4;
export function galleryPreview(items){
 const count=items.length;
 return {visible:items.slice(0,GALLERY_PREVIEW_COUNT),more:Math.max(0,count-GALLERY_PREVIEW_COUNT)};
}
