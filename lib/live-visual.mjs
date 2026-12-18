// Revisions are UTC timestamps, formatted to microsecond precision by the database.
export function visualVersion(record){return record?.outcome?.content_version||record?.outcome?.updated_at||''}
export function isNewVisualRecord(current,next){
 return !!current?.outcome?.id&&current.outcome.id===next?.outcome?.id&&visualVersion(next)>visualVersion(current);
}
