// Only bounded raster data URLs, never remote fetches, SVG or HTML. The browser re-encodes uploads.
import {MAX_COVER_LENGTH} from './studio.mjs';
export function validateCover(value){
 if(value===null)return;
 if(typeof value!=='string'||value.length>MAX_COVER_LENGTH||!value.startsWith('data:image/jpeg;base64,'))throw Error('Invalid cover image.');
 const data=value.slice('data:image/jpeg;base64,'.length);
 const bytes=Buffer.from(data,'base64');
 if(bytes.toString('base64')!==data||bytes.length<16||bytes.length>82000||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw Error('Invalid JPEG cover.');
 // Require a bounded baseline/progressive frame before scan data.
 let p=2,frame=false;while(p<bytes.length-2){if(bytes[p++]!==255)break;while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===218)break;if(marker===217||marker===0)break;if(marker===1||(marker>=208&&marker<=215))continue;if(p+2>bytes.length)break;const n=bytes.readUInt16BE(p);if(n<2||p+n>bytes.length)break;if([192,193,194].includes(marker)){if(n<8)break;const h=bytes.readUInt16BE(p+3),w=bytes.readUInt16BE(p+5);if(!h||!w||h>1200||w>1200)throw Error('Cover dimensions exceed 1200 pixels.');frame=true}p+=n}
 if(!frame)throw Error('Unsupported JPEG cover.');
}

// A missing optional social photo is valid; every supplied photo remains checked.
export function validatePresentationMedia(p){
 if(!p)return;
 validateCover(p.cover);
 validateCover(p.previewImage??null);
 for(const item of p.items)validateCover(item.photo);
 for(const item of p.questionPhotos||[])validateCover(item.photo);
}
