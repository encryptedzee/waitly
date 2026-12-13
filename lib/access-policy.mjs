import {planBillingActive} from './plans.mjs';
// These are release gates, not client options. A billing writer, provider budgets,
// model acceptance and organization isolation must be verified before enabling them.
export const releaseGates=Object.freeze({billing:planBillingActive,assistant:false,organizations:false,advancedReports:false,connections:false,autopilot:false,businessMonitoring:false});
export const pilotLimits=Object.freeze({productsPerOffer:6,responsesPerCollection:200,questionsPerCollection:10,createsPerHour:20,privateFileBytes:2097152});
export function freeAccess(){return {plan:'free',status:'active',subscriptionStatus:'none',expiresAt:null,workspace:'free',assistant:false,businessWorkspace:false,advancedReports:false,connections:false,autopilot:false,businessMonitoring:false,limits:{...pilotLimits}}}
const time=v=>v instanceof Date?v.getTime():typeof v==='string'&&v.trim()?Date.parse(v):NaN;
export function resolveAccountAccess(record,gates=releaseGates,now=Date.now()){
 const base=freeAccess();
 if(!record||!gates?.billing)return base;
 const valid=record.status==='active'&&['plus','pro','business'].includes(record.plan)&&typeof record.billing_reference==='string'&&record.billing_reference.trim().length>0&&Number.isFinite(now)&&time(record.valid_from)<=now&&time(record.expires_at)>now&&time(record.verified_at)<=now;
 if(!valid)return {...base,subscriptionStatus:record.status==='active'&&time(record.expires_at)<=now?'expired':['past_due','canceled','revoked'].includes(record.status)?record.status:'none'};
 const plan=record.plan;
 return {...base,plan,subscriptionStatus:'active',expiresAt:new Date(time(record.expires_at)).toISOString(),workspace:plan==='plus'?'free':plan,assistant:plan!=='plus'&&gates.assistant===true,businessWorkspace:plan==='business'&&gates.organizations===true,advancedReports:gates.advancedReports===true,connections:gates.connections===true,autopilot:gates.autopilot===true,businessMonitoring:plan==='business'&&gates.organizations===true&&gates.connections===true&&gates.autopilot===true&&gates.businessMonitoring===true};
}
export function mayUseAssistant(access,gates=releaseGates){return gates.billing===true&&gates.assistant===true&&access?.status==='active'&&access?.subscriptionStatus==='active'&&['pro','business'].includes(access.plan)&&access.assistant===true}
export function mayUseOrganization(access,gates=releaseGates){return gates.billing===true&&gates.organizations===true&&access?.status==='active'&&access?.subscriptionStatus==='active'&&access.plan==='business'&&access.businessWorkspace===true}
// Only use server-resolved account access, never request-body plan/flags.
// Organization membership and connector permission checks must additionally
// run on each future resource access and execution.
export function mayUseConnections(access,gates=releaseGates){return gates.billing===true&&gates.connections===true&&access?.status==='active'&&access?.subscriptionStatus==='active'&&['pro','business'].includes(access.plan)&&access.connections===true}
export function mayUseAutopilot(access,gates=releaseGates){return gates.billing===true&&gates.autopilot===true&&access?.status==='active'&&access?.subscriptionStatus==='active'&&['pro','business'].includes(access.plan)&&access.autopilot===true}
export function mayUseBusinessMonitoring(access,gates=releaseGates){return gates.businessMonitoring===true&&access?.businessMonitoring===true&&mayUseOrganization(access,gates)&&mayUseConnections(access,gates)&&mayUseAutopilot(access,gates)}
export function workspaceMode(access){return access?.subscriptionStatus==='active'&&['pro','business'].includes(access.plan)&&access.workspace===access.plan?access.plan:'free'}
export function paidPreviewFromHash(hash){const h=String(hash||'').replace(/^#/,'');return h==='preview/pro'?'pro':h==='preview/business'?'business':null}
export function publicAccountAccess(value){if(!value||!['free','plus','pro','business'].includes(value.plan)||!['free','pro','business'].includes(value.workspace)||value.status!=='active')throw Error('Account access could not be verified.');return value}
