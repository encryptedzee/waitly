// Export only the owner-visible response projection. Spreadsheet formulas are
// not executed even if a participant submits formula-like text.
export function csvCell(value){
 const raw=String(value??'');
 const safe=/^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@\uff1d\uff0b\uff0d\uff20]/u.test(raw)||/^[\u0000-\u001f]/u.test(raw)?"'"+raw:raw;
 return '"'+safe.replaceAll('"','""')+'"';
}
export function surveyResponseCsv(questions,responses){
 if(!Array.isArray(questions)||questions.length<1||questions.length>10||!Array.isArray(responses)||responses.length>200)throw Error('Response export unavailable.');
 const header=['Response number','Submitted (UTC)','Participant','Via Relay',...questions.map(q=>q.prompt)];
 const rows=responses.map((r,i)=>{
  if(!Array.isArray(r.answers)||r.answers.length!==questions.length)throw Error('Response export unavailable.');
  const date=new Date(r.created_at);
  return [i+1,Number.isFinite(date.getTime())?date.toISOString():'',r.member_name||'',r.relayed===true?'Yes':'No',...r.answers];
 });
 return '\ufeff'+[header,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
