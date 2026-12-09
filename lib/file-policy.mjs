export const MAX_FILE_BYTES=2097152;
export function filesEnabled(env=process.env){return env.WAITLY_FILE_TESTING==='true'&&Boolean(env.BLOB_READ_WRITE_TOKEN?.trim())}
export function validateFile(name,type,bytes){
 const clean=String(name||'').normalize('NFC').replace(/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'_').trim();
 if(!clean||clean.length>150||!bytes?.length||bytes.length>MAX_FILE_BYTES)throw Error('Choose a file up to 2 MB with a valid name.');
 const same=(a)=>a.every((b,i)=>bytes[i]===b);
 const kind=same([37,80,68,70,45])?'application/pdf':same([137,80,78,71,13,10,26,10])?'image/png':same([255,216,255])?'image/jpeg':null;
 if(!kind||kind!==type||!(kind==='application/pdf'?/\.pdf$/i:kind==='image/png'?/\.png$/i:/\.jpe?g$/i).test(clean))throw Error('Only matching PDF, PNG and JPEG files are supported in private testing.');
 return {filename:clean,mediaType:kind,size:bytes.length};
}
