export const noticeLabels={due_soon:'Deadline approaching',overdue:'Deadline passed',completed:'Outcome completed',declined:'Outcome declined',cancelled:'Outcome cancelled'};
export function noticeText(kind){return noticeLabels[kind]||'Activity update'}
export function noticeTone(kind){return kind==='completed'?'positive':kind==='due_soon'||kind==='overdue'?'attention':'neutral'}
