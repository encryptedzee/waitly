import {validatePresentation} from './studio.mjs';
import {publicVisualPath} from './visual-links.mjs';
import {validToken} from './outcomes.mjs';
// Only reusable visual collections can expose their promotional metadata.
export function canManageVisualSharing(row,presentation,shares,survey){
 return Boolean(publicVisualPath(row?.id)&&row.completion_rule==='single'&&row.status!=='cancelled'&&presentation&&presentation.kind!=='affiliate'&&survey&&shares?.reusable===true&&!shares.participants&&validToken(shares.guest)&&(!shares.id||shares.id===row.id));
}
export function prepareVisualSharing({row,presentation,shares,survey,enabled,confirmed}){
 if(typeof enabled!=='boolean'||enabled&&confirmed!==true)throw Error('Choose a sharing mode and confirm public exposure.');
 if(!canManageVisualSharing(row,presentation,shares,survey))throw Error('Public previews are available only for reusable visual collections.');
 const nextPresentation=validatePresentation({...presentation,publicPreview:enabled}),nextShares={...shares};
 if(enabled){nextShares.publicPreview=true;nextShares.id=row.id}else{delete nextShares.publicPreview;delete nextShares.id}
 return {presentation:nextPresentation,shares:nextShares};
}
