// The same safe projection drives the studio, template gallery, OG tags and PNG.
const styles=Object.freeze({affiliate:['Affiliate recommendations','#eadbff','#5731aa','product'],offer:['Product offer','#eadbff','#5731aa','product'],service:['Professional service','#dceafa','#28598b','service'],job:['Career opportunity','#e3e6ff','#404ba1','job'],find_work:['Professional profile','#e9e6fa','#554486','job'],community:['Community invitation','#dff4e7','#276547','community'],event:['Event registration','#fce3ed','#98365d','event'],survey:['Research survey','#dcecff','#245a93','research'],feedback:['Feedback form','#d9f4ed','#236e5c','research'],poll:['Poll & voting','#fce9cd','#925719','poll']});
const clean=(v,n)=>typeof v==='string'?v.replace(/\s+/gu,' ').trim().slice(0,n):'';
export const CARD_WIDTH=1200,CARD_HEIGHT=630;
export const genericShareCard=()=>({title:'Open a shared Fultrail activity',description:'View the details of your invitation, request or collection in Fultrail.',category:'Shared activity',tint:'#e9dfff',ink:'#6030b5',art:'private',image:null});
export function shareCardData({title,description,presentation:p={}}={},publicEnabled=p?.publicPreview===true){
 if(!publicEnabled)return genericShareCard();
 p=p||{};
 const [category,tint,ink,art]=Object.hasOwn(styles,p.kind)?styles[p.kind]:['Shared activity','#ede6ff','#5630ad','private'];
 const photo=p.previewArtOnly===true?null:p.previewImage||p.cover||p.items?.find(x=>x.photo)?.photo||null;
 const image=typeof photo==='string'&&photo.length<=110000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)?photo:null;
 return {title:clean(p.previewTitle,100)||clean(title,100)||'Your Fultrail activity',description:clean(p.previewDescription,180)||clean(description,180)||'Open this Fultrail link to view details and respond.',category,tint,ink,art,image};
}
export function previewText(v,max){if(v===undefined)return '';if(typeof v!=='string'||v.length>max)throw Error('Social preview text is too long or invalid.');return clean(v,max)}
