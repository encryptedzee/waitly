import {validConnectId,validLabel} from './connect-payload.mjs';
import {autopilotReleased} from './autopilot-policy.mjs';
import {connectReleased} from './connect-payload.mjs';
import {nativeIntelligenceReleased,summarizeNativeReport} from './native-intelligence.mjs';
import {shopifyReleased} from './shopify-policy.mjs';
import {gaReleased} from './ga-policy.mjs';
import {releaseGates} from './access-policy.mjs';
export const nativeAutopilotReleased=false;
export const nativeAutopilotLimits=Object.freeze({activePerOwner:3,totalPerOwner:20,activeGlobal:20,attemptsPerUtcDay:20,historyDays:90,notificationCooldownDays:7,batchSize:1});
export const nativeNoticeLabels=Object.freeze({quality:'Provider report limitations',coverage_gap:'Recent reporting rows missing',reported_interest:'High reported views, few reported purchased units',check_zero:'Reported zeros — check tracking',reported_trend:'Reported purchase quantities changed',historical_gaps:'Incomplete reporting history',no_pattern:'No additional reported pattern',source_unavailable:'Data source or mapping unavailable',request_failed:'Report retrieval unsuccessful',interrupted:'Worker interrupted'});
export function nativeWorkerReleased(){return nativeAutopilotReleased&&autopilotReleased&&connectReleased&&nativeIntelligenceReleased&&shopifyReleased&&gaReleased&&releaseGates.billing&&releaseGates.organizations&&releaseGates.connections&&releaseGates.autopilot&&releaseGates.businessMonitoring}
export function nativeMonitorRequest(b){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid native responsibility');
 const keys=Object.keys(b).sort().join(',');
 if(b.action==='list'&&keys==='action')return b;
 if(b.action==='create'&&keys==='action,approved,label,mappingId'&&b.approved===true&&validLabel(b.label)&&validConnectId(b.mappingId))return b;
 if(['pause','resume','cancel'].includes(b.action)&&keys==='action,id'&&validConnectId(b.id))return b;
 if(b.action==='catalog_approval'&&keys==='action,approved,id'&&validConnectId(b.id)&&typeof b.approved==='boolean')return b;
 if(b.action==='read'&&keys==='action,id,runDate'&&validConnectId(b.id)&&typeof b.runDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.runDate)&&Number.isFinite(Date.parse(b.runDate+'T00:00:00Z'))&&new Date(b.runDate+'T00:00:00Z').toISOString().slice(0,10)===b.runDate)return b;
 throw Error('Invalid native responsibility');
}
export function nativeRunProjection(report){
 const s=summarizeNativeReport(report);
 return {throughDate:report.endDate,timeZone:report.timeZone,reportedDays:s.reportedDays,weekViewed:s.recent?.unitsViewed??null,weekPurchased:s.recent?.unitsPurchased??null,kinds:s.findings.map(x=>x.kind)};
}
