import {del,get,put} from '@vercel/blob';
import {previewFileStorageEnabled} from './file-policy.mjs';

export async function putPrivateFile(sql,path,bytes){
 if(!previewFileStorageEnabled()){
  return put(path,bytes,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/octet-stream'});
 }
 const [stored]=await sql`SELECT waitly_store_preview_file(${path},decode(${bytes.toString('base64')},'base64')) AS ok`;
 if(!stored?.ok)throw Error('Preview file storage is full or the file already exists.');
}

export async function getPrivateFile(sql,path){
 if(!previewFileStorageEnabled()){
  const result=await get(path,{access:'private'});
  return result?.statusCode===200?result.stream:null;
 }
 const [file]=await sql`SELECT encode(content,'base64') AS content FROM waitly_preview_files WHERE path=${path}`;
 return file?Buffer.from(file.content,'base64'):null;
}

export async function deletePrivateFile(sql,path){
 if(!previewFileStorageEnabled())return del(path);
 await sql`DELETE FROM waitly_preview_files WHERE path=${path}`;
}
