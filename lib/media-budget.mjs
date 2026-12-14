// Bounded inline raster storage. Existing JPEG data URLs remain readable.
export const MEDIA_BUDGET=Object.freeze({product:72000,cover:110000,share:64000,total:610000,presentation:700000,request:760000,productDimension:1000});
export const LEGACY_PRESENTATION_BYTES=120000;
export const largerMediaReady=async sql=>(await sql`SELECT to_regprocedure('public.waitly_visual_media_v2()') IS NOT NULL AS ready`)[0]?.ready===true;
export function photoDraftName(filename,index){return String(filename||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,100)||'Product '+(index+1)}
