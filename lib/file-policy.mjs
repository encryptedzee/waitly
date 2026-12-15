export const LEGACY_FILE_BYTES=2097152,MAX_FILE_BYTES=4194304;
export const LEGACY_ACCEPT='.pdf,.png,.jpg,.jpeg';
export const EXTENDED_ACCEPT=LEGACY_ACCEPT+',.docx,.xlsx,.pptx,.txt,.csv';
const formats={pdf:['application/pdf'],png:['image/png'],jpg:['image/jpeg'],jpeg:['image/jpeg'],docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],pptx:['application/vnd.openxmlformats-officedocument.presentationml.presentation'],txt:['text/plain'],csv:['text/csv','application/csv','text/plain','application/vnd.ms-excel']};
const officeMarkers={docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml'};
export function previewFileStorageEnabled(env=process.env){return env.VERCEL_ENV==='preview'&&env.WAITLY_PREVIEW_FILE_STORE==='postgres'}
export function filesEnabled(env=process.env){return env.WAITLY_FILE_TESTING==='true'&&(previewFileStorageEnabled(env)||Boolean(env.BLOB_READ_WRITE_TOKEN?.trim()))}
export function fileOptions(extended=false){return {maxBytes:extended?MAX_FILE_BYTES:LEGACY_FILE_BYTES,accept:extended?EXTENDED_ACCEPT:LEGACY_ACCEPT}}
export async function extendedFilesReady(sql){const [row]=await sql`SELECT to_regprocedure('public.waitly_file_upload_v2()') IS NOT NULL AS ready`;return row?.ready===true}
function validOffice(bytes,marker){
 // Validate the ZIP directory without extracting untrusted data. This is NOT malware scanning.
 if(bytes.length<22||bytes.readUInt32LE(0)!==0x04034b50)return false;
 let end=-1;for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--){if(bytes.readUInt32LE(p)===0x06054b50&&p+22+bytes.readUInt16LE(p+20)===bytes.length){end=p;break}}
 if(end<0||bytes.readUInt16LE(end+4)||bytes.readUInt16LE(end+6))return false;
 const count=bytes.readUInt16LE(end+10),length=bytes.readUInt32LE(end+12),offset=bytes.readUInt32LE(end+16);
 if(count<1||count>2000||bytes.readUInt16LE(end+8)!==count||offset+length!==end)return false;
 let p=offset,total=0;const names=new Set();
 for(let i=0;i<count;i++){
  if(p+46>end||bytes.readUInt32LE(p)!==0x02014b50)return false;
  const flags=bytes.readUInt16LE(p+8),method=bytes.readUInt16LE(p+10),size=bytes.readUInt32LE(p+24),nameLen=bytes.readUInt16LE(p+28),extra=bytes.readUInt16LE(p+30),comment=bytes.readUInt16LE(p+32),local=bytes.readUInt32LE(p+42),next=p+46+nameLen+extra+comment;
  if(flags&1||![0,8].includes(method)||!nameLen||next>end||local+30>offset||bytes.readUInt32LE(local)!==0x04034b50)return false;
  const name=bytes.subarray(p+46,p+46+nameLen).toString('utf8');
  if(name.includes('\\')||name.startsWith('/')||name.split('/').includes('..')||/[\u0000-\u001f]/.test(name)||names.has(name)||/vbaProject\.bin|(^|\/)activeX\/|(^|\/)embeddings\//i.test(name))return false;
  total+=size;if(total>100*1024*1024)return false;
  names.add(name);p=next;
 }
 return p===end&&names.has('[Content_Types].xml')&&names.has('_rels/.rels')&&names.has(marker);
}
export function validateFile(name,type,bytes,{extended=true}={}){
 const clean=String(name||'').normalize('NFC').replace(/[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'_').trim();
 const ext=clean.split('.').pop()?.toLowerCase(),max=fileOptions(extended).maxBytes;
 if(!clean||clean.length>150||!bytes?.length||bytes.length>max)throw Error('Choose a file up to '+Math.floor(max/1048576)+' MB with a valid name.');
 if(!Object.hasOwn(formats,ext)||(!extended&&!['pdf','png','jpg','jpeg'].includes(ext))||!clean.includes('.')||!(type===''||type==='application/octet-stream'||formats[ext].includes(type)))throw Error('Choose a supported file format.');
 const same=a=>a.every((b,i)=>bytes[i]===b);
 let valid=false;
 if(ext==='pdf')valid=same([37,80,68,70,45]);
 else if(ext==='png')valid=same([137,80,78,71,13,10,26,10]);
 else if(ext==='jpg'||ext==='jpeg')valid=same([255,216,255]);
 else if(Object.hasOwn(officeMarkers,ext))valid=validOffice(bytes,officeMarkers[ext]);
 else if(ext==='txt'||ext==='csv'){try{const value=new TextDecoder('utf-8',{fatal:true}).decode(bytes);valid=!!value.trim()&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)}catch{}}
 if(!valid)throw Error('File content does not match the selected format.');
 return {filename:clean,mediaType:formats[ext][0],size:bytes.length};
}
