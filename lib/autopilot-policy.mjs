import {validConnectId,validProductId,validLabel} from './connect-payload.mjs';
export const autopilotReleased=false;
export const autopilotLimits=Object.freeze({activeAssignments:20,totalAssignments:50,historyDays:90,reminderDays:7,batchSize:25,dailyGlobalRuns:100});
export const monitorKinds=Object.freeze(['data_gap','no_views','low_conversion','purchases_up','purchases_down','insufficient_history']);
export function validateMonitorRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='action,approved,connectionId,label,productId'||b.action!=='create'||b.approved!==true||!validConnectId(b.connectionId)||!validProductId(b.productId)||!validLabel(b.label))throw Error('Approve a named daily responsibility for one connected product.');
 return {connectionId:b.connectionId,productId:b.productId,label:b.label};
}
export function localMonitorTransition(state,action){
 const transitions={draft:{approve:'active'},active:{pause:'paused',cancel:'cancelled'},paused:{resume:'active',cancel:'cancelled'},cancelled:{}};
 const next=transitions[state]?.[action];if(!next)throw Error('This responsibility cannot change to that state.');return next;
}
export function newAlertKinds(current,previous=[],recent=[]){
 if(![current,previous,recent].every(a=>Array.isArray(a)&&a.every(k=>monitorKinds.includes(k))))throw Error('Invalid monitoring state');
 return [...new Set(current)].filter(k=>!previous.includes(k)||!recent.includes(k));
}
