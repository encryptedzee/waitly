export const catalogKind=kind=>kind==='offer'||kind==='affiliate';
export const affiliateDisclosure='This page contains affiliate links. The creator may earn a commission if you buy through them.';
export const mayPublishAffiliate=(access,now=Date.now())=>access?.plan==='business'&&access?.status==='active'&&access?.subscriptionStatus==='active'&&Date.parse(access.expiresAt)>now;
export const affiliateQuestions=()=>[{prompt:'How do you feel about these recommendations?',type:'choice',options:['Interested','I might share with a friend','Not for me']}];
export function affiliateUrl(value){
 if(value==null||value==='')return '';
 if(typeof value!=='string'||value.length>1500)throw Error('Enter a valid affiliate destination.');
 let u;try{u=new URL(value)}catch{throw Error('Enter a valid HTTPS affiliate destination.')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||u.hostname.endsWith('.localhost')||u.hostname.endsWith('.local')||/^\d+(?:\.\d+){3}$/.test(u.hostname)||u.hostname.includes(':'))throw Error('Use a public HTTPS merchant website.');
 return u.href;
}
