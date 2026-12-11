// Pricing and experience definitions. Paid access is not launched.
// Neither a client-selected plan nor an AI provider configuration is proof of a subscription.
export const planBillingActive=false;
export const plans=[
 {id:'free',name:'Free',price:0,description:'Create, share and manage outcomes yourself.',headline:'Make it yourself.',features:['Manual service-specific creation','Editable visual templates and product photos','Reusable and private request links','Relay sharing and basic response analytics','Personal activity workspace','Limited monthly research collections (planned)']},
 {id:'pro',name:'Pro',price:9,description:'Delegate preparation and analysis to your personal assistant.',headline:'Describe it. Waitly prepares it.',features:['Everything in Free','Chat-first AI creation and editing','Review and publish without a manual wizard','Voice and attachment interpretation','Contextual insights and advanced reports','Higher, metered usage allowances','Limited personal automations and connections (planned)']},
 {id:'business',name:'Business',price:29,description:'Coordinate an organization, not just individual activities.',headline:'Monitor and coordinate your business.',features:['Everything in Pro','Shared company workspace','Employee roles and assigned activities','Company branding and reusable assets','Centralized inquiries and consolidated reports','Higher, metered team allowances','Continuous cross-platform business monitoring (planned)','Business intelligence alerts and delegated workflows (planned)']}
];
export const currentAccountAccess=()=>({plan:'free',status:'active',assistant:false,businessWorkspace:false});
// This check must receive server-derived account access, never request-body fields.
// Replace the free-only resolver with verified billing entitlements before enabling paid access.
export function assistantAllowed(access){return planBillingActive===true&&access?.status==='active'&&['pro','business'].includes(access.plan)&&access.assistant===true}
export const proposedBusinessRoles=[
 {role:'Owner',permissions:'Manage billing, organization settings, team access and all company activities.'},
 {role:'Administrator',permissions:'Manage team activity, assignments and reports; no billing or ownership changes.'},
 {role:'Member',permissions:'Create company activities and manage only assigned work or authorized records.'},
 {role:'Viewer',permissions:'Read only the reports and activities explicitly shared with them.'}
];
