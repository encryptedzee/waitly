// Fixed editorial example images. Never serialized into recipient records.
// See https://www.pexels.com/license/; stock subjects do not endorse Waitly.
const assets={
 offer:[325057,'Mateusz Dach'],service:[7653984,'Thirdman'],job:[5439143,'Tima Miroshnichenko'],find_work:[4623089,'Ketut Subiyanto'],community:[5029853,'Anna Shvets'],event:[28683737,'Viridiana Rivera'],survey:[6549856,'Tima Miroshnichenko'],feedback:[6248988,'Kampus Production'],poll:[8199761,'Yan Krukau']
};
export function sampleVisual(kind){const entry=assets[kind];if(!entry)return null;const [id,credit]=entry;return {src:'https://images.pexels.com/photos/'+id+'/pexels-photo-'+id+'.jpeg?auto=compress&cs=tinysrgb&w=900',credit:credit+' / Pexels',source:'https://www.pexels.com/photo/'+id+'/'}}
