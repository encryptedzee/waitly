import {pilotSolutions} from '../../../lib/solution-discovery.mjs';
import {collectionLimits} from '../../../lib/collection-limits.mjs';
import {fileCollectionsReady,fileAllowance} from '../../../lib/file-collections.mjs';
import {MEDIA_BUDGET,LEGACY_PRESENTATION_BYTES,largerMediaReady} from '../../../lib/media-budget.mjs';
import {businessProfileReady} from '../../../lib/business-profile.mjs';
import {mayPublishAffiliate,catalogKind} from '../../../lib/affiliate.mjs';
import {enforceImageLimit} from '../../../lib/collection-limits.mjs';
import {extendedFilesReady} from '../../../lib/file-policy.mjs';
import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {randomUUID} from 'node:crypto';
import {filesEnabled} from '../../../lib/file-policy.mjs';
import {validateSurvey,validateAnswers,analyzeSurvey,validResponseKey} from '../../../lib/surveys.mjs';
import {validateMilestones,trackingAction} from '../../../lib/milestones.mjs';
import {validRelayCode} from '../../../lib/relay.mjs';
import {validatePresentation,productQuestions,validateQuestionPhotoAlignment} from '../../../lib/studio.mjs';
import {validatePresentationMedia} from '../../../lib/cover-policy.mjs';
import {canManageVisualSharing,prepareVisualSharing} from '../../../lib/visual-sharing.mjs';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {catalogEditingReady,deadlineEditingReady,updateLinkCatalog,updateLinkContent} from '../../../lib/live-content.mjs';
import {validateCatalogEdits} from '../../../lib/live-catalog.mjs';
import {linkMessagingReady} from '../../../lib/link-messages.mjs';
import {linkDocumentReady} from '../../../lib/link-documents.mjs';
import {linkRemindersReady,reminderHours} from '../../../lib/link-reminders.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {surveyResponseCsv} from '../../../lib/survey-export.mjs';
import {requiresPlusForPublication,mayPublishResearch} from '../../../lib/plus-policy.mjs';
import {mayUseAssistant} from '../../../lib/access-policy.mjs';
import {publicationRequest,publicationReceipt,publicShares,matchesPublication} from '../../../lib/assistant-publication.mjs';
import {sealShares,openShares,isOutcomeId} from '../../../lib/share-vault.mjs';
import {allowed,digest,token,validToken,validateCreate,validateParticipants,groupActions,verifyKey} from '../../../lib/outcomes.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
function reply(data,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})}
export async function POST(req){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  const raw=await req.text();if(raw.length>MEDIA_BUDGET.request)return reply({error:'Request too large'},413);
  let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
  if(!b||typeof b!=='object')return reply({error:'Invalid request'},400);
  if(raw.length>130000&&!['create','manage_edit_catalog'].includes(b.action))return reply({error:'Request too large'},413);
  if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
  const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'outcomes');
  const managed=['manage_read','manage_update','manage_track','manage_survey_close','manage_relay','manage_survey_export','manage_public_preview','manage_edit_content','manage_edit_catalog','manage_reminders'].includes(b.action);
  const creator=(managed||['create','assistant_publish','list'].includes(b.action))?await requireCreator(req):null;
  if(creator)await limitActor(sql,['create','assistant_publish'].includes(b.action)?'create':'manage',creator.uid);
  let publication=null;
  if(b.action==='assistant_publish'){
   if(!mayUseAssistant(await readAccountAccess(sql,creator.uid)))return reply({error:'Assistant publishing is not available for this account.'},403);
   try{publication=publicationRequest(b,creator.uid,process.env.WAITLY_LINK_KEY,filesEnabled());b=publication.payload}catch(e){return reply({error:e.message},e?.status===503?503:400)}
  }
  if(b.action==='list'){
   const outcomes=await sql`SELECT id,mode,title,deadline,status,created_at,updated_at,completion_rule FROM waitly_outcomes WHERE owner_uid=${creator.uid} ORDER BY created_at DESC,id DESC LIMIT 100`;
   const counts=await sql`SELECT count(*)::integer AS total,count(*) FILTER (WHERE status IN ('pending','in_progress'))::integer AS active,count(*) FILTER (WHERE status='completed')::integer AS completed,count(*) FILTER (WHERE status IN ('pending','in_progress') AND deadline<=now())::integer AS overdue,count(*) FILTER (WHERE status IN ('pending','in_progress') AND deadline>now() AND deadline<=now()+interval '24 hours')::integer AS due_soon FROM waitly_outcomes WHERE owner_uid=${creator.uid}`;
   const priorities=await sql`SELECT id,mode,title,deadline,status,completion_rule,CASE WHEN deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS attention FROM waitly_outcomes WHERE owner_uid=${creator.uid} AND status IN ('pending','in_progress') AND deadline<=now()+interval '24 hours' ORDER BY deadline ASC,id ASC LIMIT 8`;
   const trackingAlerts=await sql`SELECT o.id,o.title,o.deadline,p.issue_text IS NOT NULL AS blocked,(SELECT count(*)::integer FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state='submitted') AS review_count,NOT EXISTS(SELECT 1 FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state<>'accepted') AS ready_for_final FROM waitly_outcomes o JOIN waitly_tracked_projects p ON p.outcome_id=o.id WHERE o.owner_uid=${creator.uid} AND o.status IN ('pending','in_progress') AND (p.issue_text IS NOT NULL OR EXISTS(SELECT 1 FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state='submitted') OR (p.accepted_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state<>'accepted'))) ORDER BY (p.issue_text IS NOT NULL) DESC,o.deadline,o.id LIMIT 20`;
   return reply({outcomes,counts:counts[0],priorities,trackingAlerts});
  }
  if(b.action==='create'){
   if(b.mode!=='request')return reply({error:'New Waitlys use the unified request flow.'},400);
   let v,names,milestones,survey,presentation;try{v=validateCreate(b);names=validateParticipants(b,v.mode);milestones=validateMilestones(b.milestones,names);survey=validateSurvey(b.survey,names);presentation=validatePresentation(b.presentation);if(presentation){if(!survey||names.length)throw Error('Visual pages require a reusable collection.');validatePresentationMedia(presentation);if(catalogKind(presentation.kind))survey=validateSurvey({...survey,questions:productQuestions(presentation.items,survey.questions,presentation.kind==='affiliate')},names);validateQuestionPhotoAlignment(presentation,survey.questions)}}catch(e){return reply({error:e.message},400)}
   if(!(presentation?pilotSolutions.includes(presentation.kind):!!survey)||b.fileRequest===true||milestones.length)return reply({error:'Choose Product Catalog, Live Survey or Campaigns to publish a new link.'},400);
   let limitCatalog=false;
   if(presentation){if(new TextEncoder().encode(JSON.stringify(presentation)).length>LEGACY_PRESENTATION_BYTES&&!await largerMediaReady(sql))return reply({error:'Enhanced photo storage is not available yet. Your draft is safe; retry later.'},503);const access=await readAccountAccess(sql,creator.uid);limitCatalog=presentation.kind==='offer'&&!mayPublishResearch(access);if(presentation.kind==='affiliate'){
    if(!mayPublishAffiliate(access))return reply({error:'Fultrail Business is required to publish affiliate campaigns.'},403);
    if(!await businessProfileReady(sql))return reply({error:'Business onboarding infrastructure is not ready.'},503);
    const [profile]=await sql`SELECT profile FROM waitly_business_profiles WHERE owner_uid=${creator.uid}`;
    if(!profile?.profile)return reply({error:'Complete Business onboarding before publishing.'},409);
    if(b.confirmPublic!==true||presentation.publicPreview!==true)return reply({error:'Confirm public storefront publication.'},400);
    presentation=validatePresentation({...presentation,fields:{...presentation.fields,seller:profile.profile.name},publicPreview:true});
   }try{enforceImageLimit(presentation,access)}catch(e){return reply({error:e.message},403)}}
   if(b.fileRequest!==undefined&&typeof b.fileRequest!=='boolean')return reply({error:'Invalid file request'},400);const fileRequest=b.fileRequest===true;if(fileRequest&&(!filesEnabled()||milestones.length))return reply({error:'Document collection is not available.'},409);
   const openFiles=b.openFiles===true;
   if(b.openFiles!==undefined&&typeof b.openFiles!=='boolean')return reply({error:'Invalid file collection'},400);
   if(openFiles&&(!fileRequest||names.length||!await fileCollectionsReady(sql)))return reply({error:'Reusable document collection is not available.'},409);
   if(survey&&(fileRequest||milestones.length))return reply({error:'Choose one collection workflow.'},400);
   if(requiresPlusForPublication(survey,presentation)&&!mayPublishResearch(await readAccountAccess(sql,creator.uid)))return reply({error:'Fultrail Plus or Business is required to publish surveys, feedback and polls. You can still design and preview your collection.'},403);
   const id=publication?.id||randomUUID(),owner=token(),guest=token(),members=names.map(name=>({name,token:token()})),rule=members.length?'all':'single';
   const shares=members.length?{participants:members}:{guest,...(survey||openFiles?{reusable:true}:{}),...(openFiles?{openFiles:true}:{}),...(survey&&presentation?.publicPreview===true?{publicPreview:true,id}: {})};
   const encrypted=sealShares(publicationReceipt(shares,publication),process.env.WAITLY_LINK_KEY,creator.uid,id);
   const packed=JSON.stringify(members.map(m=>({name:m.name,token_hash:digest(m.token)})));
   const plan=JSON.stringify(milestones.map((title,i)=>({position:i+1,title})));const insert=openFiles?sql`WITH created AS (INSERT INTO waitly_outcomes(id,mode,title,description,deadline,owner_hash,guest_hash,completion_rule,owner_uid,share_ciphertext) VALUES (${id},${v.mode},${v.title},${v.description},${v.deadline},${digest(owner)},${digest(guest)},'single',${creator.uid},${encrypted}) ON CONFLICT(id) DO NOTHING RETURNING id), collection AS (INSERT INTO waitly_open_file_collections(outcome_id) SELECT id FROM created RETURNING outcome_id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status) SELECT outcome_id,'owner','pending' FROM collection RETURNING outcome_id) SELECT outcome_id AS id FROM logged`:sql`WITH created AS (INSERT INTO waitly_outcomes(id,mode,title,description,deadline,owner_hash,guest_hash,completion_rule,owner_uid,share_ciphertext) SELECT ${id}::uuid,${v.mode},${v.title},${v.description},${v.deadline}::timestamptz,${digest(owner)},${digest(guest)},${rule},${creator.uid},${encrypted}
    WHERE NOT ${limitCatalog}::boolean OR NOT EXISTS (
     SELECT 1 FROM waitly_presentations p JOIN waitly_outcomes o ON o.id=p.outcome_id
     LEFT JOIN waitly_surveys s ON s.outcome_id=o.id
     WHERE o.owner_uid=${creator.uid} AND p.presentation->>'kind'='offer'
       AND o.status IN ('pending','in_progress') AND o.deadline>now() AND s.closed_at IS NULL
    ) ON CONFLICT(id) DO NOTHING RETURNING id), survey_config AS (INSERT INTO waitly_surveys(outcome_id,questions,target,relay,outreach_enabled) SELECT id,${JSON.stringify(survey?.questions||[])}::jsonb,${survey?.target||1}::integer,${survey?.relay||false}::boolean,${survey?.outreach||false}::boolean FROM created WHERE ${!!survey}::boolean RETURNING outcome_id), visual_page AS (INSERT INTO waitly_presentations(outcome_id,presentation) SELECT id,${JSON.stringify(presentation||{})}::jsonb FROM created WHERE ${!!presentation}::boolean RETURNING outcome_id), file_request AS (INSERT INTO waitly_file_requests(outcome_id) SELECT id FROM created WHERE ${fileRequest}::boolean RETURNING outcome_id), project AS (INSERT INTO waitly_tracked_projects(outcome_id) SELECT id FROM created WHERE jsonb_array_length(${plan}::jsonb)>0 RETURNING outcome_id), checklist AS (INSERT INTO waitly_milestones(outcome_id,position,title) SELECT project.outcome_id,m.position,m.title FROM project CROSS JOIN jsonb_to_recordset(${plan}::jsonb) AS m(position integer,title text) RETURNING outcome_id), members AS (INSERT INTO waitly_participants(outcome_id,name,token_hash) SELECT created.id,p.name,p.token_hash FROM created CROSS JOIN jsonb_to_recordset(${packed}::jsonb) AS p(name text,token_hash text) RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status) SELECT id,'owner','pending' FROM created RETURNING id) SELECT created.id FROM created,logged`;
   const rows=limitCatalog?(await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${'catalog:'+creator.uid},0))`,
    insert
   ]))[1]:await insert;
   if(!rows.length){
    if(limitCatalog&&!publication)return reply({error:'Free includes one live Product Catalog. Close your current catalog or upgrade to publish another.'},409);
    if(!publication)return reply({error:'Could not create the activity. Try again.'},409);
    const [existing]=await sql`SELECT share_ciphertext FROM waitly_outcomes WHERE id=${id}::uuid AND owner_uid=${creator.uid}`;
    const receipt=existing?.share_ciphertext?openShares(existing.share_ciphertext,process.env.WAITLY_LINK_KEY,creator.uid,id):null;
    if(!matchesPublication(receipt,publication))return reply({error:'This approval operation was already used for different content. Check My activities.'},409);
    return reply({id,...publicShares(receipt),replayed:true},200);
   }
   return reply({id:rows[0].id,...shares,canManagePublicPreview:!!(survey&&presentation&&!members.length)},201);
  }
  if(!managed&&!['read','visual_version','update','track','survey_submit','survey_status'].includes(b.action))return reply({error:'Unknown action'},400);
  if(managed&&!isOutcomeId(b.id))return reply({error:'Activity not found'},404);
  if(!managed&&!validToken(b.token))return reply({error:'Link not found'},404);
  const hash=managed?null:digest(b.token);
  const rows=managed?await sql`SELECT id,mode,title,description,deadline,status,created_at,updated_at,completed_at,completion_rule,share_ciphertext,
   to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS content_version,
   NULL::uuid AS member_id,NULL::text AS member_name,NULL::text AS member_status,'owner' AS role FROM waitly_outcomes WHERE id=${b.id}::uuid AND owner_uid=${creator.uid}`:await sql`SELECT o.id,o.mode,o.title,o.description,o.deadline,o.status,o.created_at,o.updated_at,o.completed_at,o.completion_rule,to_char(o.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS content_version,m.id AS member_id,m.name AS member_name,m.status AS member_status,CASE WHEN o.owner_uid IS NULL AND o.owner_hash=${hash} THEN 'owner' WHEN m.id IS NOT NULL THEN 'participant' ELSE 'guest' END AS role FROM waitly_outcomes o LEFT JOIN waitly_participants m ON m.outcome_id=o.id AND m.token_hash=${hash} WHERE (o.owner_uid IS NULL AND o.owner_hash=${hash}) OR (o.completion_rule='single' AND o.guest_hash=${hash}) OR m.id IS NOT NULL`;
  if(!rows.length)return reply({error:'Link not found'},404);
  if(!managed)await limitActor(sql,['read','survey_status','visual_version'].includes(b.action)?'recipient_read':'recipient_update',hash);
  const {share_ciphertext,...row}=rows[0];
  if(b.action==='visual_version'){
   if(row.role!=='guest')return reply({error:'Link not found'},404);
   return reply({id:row.id,version:row.content_version,status:row.status});
  }
  if(b.action==='manage_reminders'){
   if(typeof b.enabled!=='boolean'||!reminderHours.includes(b.hours)||typeof b.updatedAt!=='string'||!Number.isFinite(Date.parse(b.updatedAt))){
    return reply({error:'Choose valid reminder settings.'},400);
   }
   if(!await linkRemindersReady(sql))return reply({error:'Reminder settings are temporarily unavailable.'},503);
   const [result]=await sql`SELECT waitly_update_link_reminders(${row.id}::uuid,${creator.uid},${b.updatedAt}::timestamptz,${b.enabled},${b.hours}) AS ok`;
   return result?.ok?reply({ok:true}):reply({error:'The link changed or closed. Refresh and try again.'},409);
  }
  if(b.action==='manage_edit_catalog'){
   if(!['pending','in_progress'].includes(row.status))return reply({error:'Only active links can be edited.'},409);
   if(typeof b.updatedAt!=='string'||!Number.isFinite(Date.parse(b.updatedAt)))return reply({error:'Refresh the link before editing.'},400);
   if(!await catalogEditingReady(sql))return reply({error:'Live product editing is temporarily unavailable.'},503);
   const [visual]=await sql`SELECT presentation FROM waitly_presentations WHERE outcome_id=${row.id}`;
   if(!catalogKind(visual?.presentation?.kind))return reply({error:'This link has no editable products.'},409);
   const access=await readAccountAccess(sql,creator.uid);
   if(visual.presentation.kind==='affiliate'&&!mayPublishAffiliate(access))return reply({error:'An active Fultrail Business plan is required to edit affiliate products.'},403);
   let products;
   try{products=validateCatalogEdits(visual.presentation,b.products,access)}catch(e){return reply({error:e.message},400)}
   const nextPresentation={...visual.presentation,items:visual.presentation.items.map((item,index)=>{const edit=products.find(p=>p.index===index);if(!edit)return item;const {index:_,...fields}=edit;return {...item,...fields}})};
   if(new TextEncoder().encode(JSON.stringify(nextPresentation)).length>LEGACY_PRESENTATION_BYTES&&!await largerMediaReady(sql))return reply({error:'Enhanced photo storage is not available yet.'},503);
   const content=await updateLinkCatalog(sql,{id:row.id,ownerUid:creator.uid,updatedAt:b.updatedAt,products});
   if(!content)return reply({error:'The link changed elsewhere. Refresh and try again.'},409);
   return reply({ok:true,content,products});
  }
  if(b.action==='manage_edit_content'){
   if(!['pending','in_progress'].includes(row.status))return reply({error:'Only active links can be edited.'},409);
   const title=typeof b.title==='string'?b.title.trim():'',description=typeof b.description==='string'?b.description.trim():null;
   if(!title||title.length>120||description===null||description.length>2000)return reply({error:'Use a title of 1–120 characters and description of up to 2000 characters.'},400);
   if(typeof b.updatedAt!=='string'||!Number.isFinite(Date.parse(b.updatedAt)))return reply({error:'Refresh the link before editing.'},400);
   let deadline=null;
   if(Object.hasOwn(b,'deadline')){
    const time=typeof b.deadline==='string'?Date.parse(b.deadline):NaN;
    if(!Number.isFinite(time)||time<=Date.now())return reply({error:'Choose a future deadline.'},400);
    deadline=new Date(time).toISOString();
    if(!await deadlineEditingReady(sql))return reply({error:'Deadline editing is temporarily unavailable.'},503);
   }
   const saved=await updateLinkContent(sql,{id:row.id,ownerUid:creator.uid,title,description,deadline,updatedAt:b.updatedAt});
   if(!saved)return reply({error:'The link changed elsewhere. Refresh and try again.'},409);
   return reply({ok:true,updatedAt:saved.updated_at,content:saved});
  }
  const surveyRows=await sql`SELECT questions,target,relay,outreach_enabled,closed_at,close_reason FROM waitly_surveys WHERE outcome_id=${row.id}`;const surveyConfig=surveyRows[0]||null;
  if(b.action==='manage_public_preview'){
   if(typeof b.enabled!=='boolean'||b.enabled&&b.confirmed!==true)return reply({error:'Confirm the public sharing choice.'},400);
   const [visual]=await sql`SELECT p.presentation,o.guest_hash FROM waitly_presentations p JOIN waitly_outcomes o ON o.id=p.outcome_id WHERE o.id=${row.id}::uuid AND o.owner_uid=${creator.uid}`;
   if(!visual||!share_ciphertext)return reply({error:'Public previews require a reusable visual collection.'},409);
   if(visual.presentation.kind==='affiliate')return reply({error:'Business storefronts are public. Close the campaign to stop distribution.'},409);
   let next;try{const current=openShares(share_ciphertext,process.env.WAITLY_LINK_KEY,creator.uid,row.id);if(!validToken(current.guest)||digest(current.guest)!==visual.guest_hash)throw Error('Invalid share record.');next=prepareVisualSharing({row,presentation:visual.presentation,shares:current,survey:surveyConfig,enabled:b.enabled,confirmed:b.confirmed});validatePresentationMedia(next.presentation)}catch(e){return reply({error:e.message},409)}
   if(b.enabled&&requiresPlusForPublication(surveyConfig,next.presentation)&&!mayPublishResearch(await readAccountAccess(sql,creator.uid)))return reply({error:'An active Plus or Business subscription is required to enable public research previews.'},403);
   const sealed=sealShares(next.shares,process.env.WAITLY_LINK_KEY,creator.uid,row.id);
   // Atomically update both opt-ins; compare previous encrypted shares and presentation.
   const changed=await sql`WITH updated AS (UPDATE waitly_outcomes o SET share_ciphertext=${sealed},updated_at=now() FROM waitly_presentations p WHERE o.id=${row.id}::uuid AND o.owner_uid=${creator.uid} AND o.completion_rule='single' AND o.status<>'cancelled' AND o.share_ciphertext=${share_ciphertext} AND o.guest_hash=${visual.guest_hash} AND p.outcome_id=o.id AND p.presentation=${JSON.stringify(visual.presentation)}::jsonb RETURNING o.id,o.updated_at) UPDATE waitly_presentations p SET presentation=${JSON.stringify(next.presentation)}::jsonb FROM updated WHERE p.outcome_id=updated.id RETURNING p.outcome_id,updated.updated_at`;
   if(!changed.length)return reply({error:'Sharing was changed elsewhere. Refresh the activity and try again.'},409);
   return reply({id:row.id,...publicShares(next.shares),canManagePublicPreview:true,updatedAt:changed[0].updated_at});
  }
  if(b.action==='manage_survey_export'){
   if(!surveyConfig)return reply({error:'Collection not found'},404);
   if(!mayPublishResearch(await readAccountAccess(sql,creator.uid)))return reply({error:'An active verified Plus or Business subscription is required to export responses.'},403);
   const responses=await sql`SELECT r.answers,r.created_at,p.name AS member_name,(v.source_id IS NOT NULL) AS relayed FROM waitly_survey_responses r LEFT JOIN waitly_participants p ON p.id=r.member_id LEFT JOIN waitly_relay_visits v ON v.outcome_id=r.outcome_id AND v.browser_hash=r.response_hash AND r.member_id IS NULL WHERE r.outcome_id=${row.id} ORDER BY r.created_at,r.id`;
   const csv=surveyResponseCsv(surveyConfig.questions,responses);
   return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="fultrail-responses-'+row.id+'.csv"','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
  }
  if(b.action==='manage_relay'){
   if(!surveyConfig||typeof b.enabled!=='boolean')return reply({error:'Invalid outreach request'},400);
   const [x]=await sql`SELECT waitly_set_relay(${row.id}::uuid,${creator.uid}::text,${b.enabled}::boolean) AS ok`;
   return x?.ok?reply({ok:true}):reply({error:'Relay is available only for reusable collections.'},409);
  }
  if(['survey_submit','survey_status','manage_survey_close'].includes(b.action)){
   if(!surveyConfig)return reply({error:'Collection not found'},404);
   if(b.action==='manage_survey_close'){const [x]=await sql`SELECT waitly_close_survey(${row.id}::uuid,${creator.uid}::text) AS ok`;return x?.ok?reply({ok:true}):reply({error:'Collection is already closed'},409)}
   if(!['guest','participant'].includes(row.role))return reply({error:'Collection not found'},404);
   const key=row.role==='participant'?hash:validResponseKey(b.responseKey)?digest(b.responseKey):null;
   if(!key)return reply({error:'Invalid response key'},400);
   if(b.action==='survey_status'){const [x]=await sql`SELECT EXISTS(SELECT 1 FROM waitly_survey_responses WHERE outcome_id=${row.id} AND ((${row.member_id}::uuid IS NOT NULL AND member_id=${row.member_id}::uuid) OR (${row.member_id}::uuid IS NULL AND member_id IS NULL AND response_hash=${key}))) AS submitted`;return reply({submitted:x?.submitted===true})}
   let answers;try{answers=validateAnswers(surveyConfig.questions,b.answers)}catch(e){return reply({error:e.message},400)}
   // Best-effort attribution before submission so the last response can still be measured.
   // Failure of measurement must not block a valid response.
   if(row.role==='guest'&&surveyConfig.relay&&surveyConfig.outreach_enabled){
    try{await sql`SELECT waitly_record_relay(${hash},${key},${validRelayCode(b.relaySource)?b.relaySource:null}::uuid,'visit')`}catch(e){console.warn('Relay attribution unavailable:',e?.code||'unknown')}
   }
   const [x]=await sql`SELECT waitly_submit_survey(${row.id}::uuid,${hash}::text,${key}::text,${JSON.stringify(answers)}::jsonb) AS result`;
   if(['saved','duplicate'].includes(x?.result))return reply({ok:true,duplicate:x.result==='duplicate'});
   return reply({error:x?.result==='closed'?'Collection is closed.':x?.result==='invalid'?'Check your answers.':'Response not permitted.'},x?.result==='closed'?409:400);
  }
  const projectRows=await sql`SELECT accepted_at,finalized_at,issue_text,issue_opened_at FROM waitly_tracked_projects WHERE outcome_id=${row.id}`;const project=projectRows[0]||null;
  const baseActions=row.role==='participant'?groupActions(row.status,row.member_status):allowed(row.mode,row.role,row.status);
  const [fileRequestRow]=await sql`SELECT EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=${row.id}) AS required`;
  const modernFiles=await fileCollectionsReady(sql);
  const [openCollection]=modernFiles?await sql`SELECT true AS open FROM waitly_open_file_collections WHERE outcome_id=${row.id}`:[];
  const openFiles=openCollection?.open===true,required=openFiles||!!fileRequestRow?.required;
  let allowance=null;
  if(modernFiles&&(required||project)){
   const [totals]=await sql`SELECT owner_uid,(SELECT count(*) FROM waitly_files WHERE outcome_id=o.id AND state='ready')+(SELECT count(*) FROM waitly_open_files WHERE outcome_id=o.id AND state='ready') AS received,(SELECT count(*) FROM waitly_files WHERE outcome_id=o.id)+(SELECT count(*) FROM waitly_open_files WHERE outcome_id=o.id) AS reserved FROM waitly_outcomes o WHERE o.id=${row.id}`;
   if(totals?.owner_uid){const max=collectionLimits(await readAccountAccess(sql,totals.owner_uid)).files;allowance=fileAllowance(totals.received,totals.reserved,max,row.role==='owner')}
  }
  const fileRows=openFiles?(row.role==='owner'?await sql`SELECT id,filename,media_type,byte_size,created_at,submitter AS member_name FROM waitly_open_files WHERE outcome_id=${row.id} AND state='ready' ORDER BY created_at,id`:[]):(required||project)?await sql`SELECT f.id,f.filename,f.media_type,f.byte_size,f.milestone_position,f.created_at,p.name AS member_name FROM waitly_files f LEFT JOIN waitly_participants p ON p.id=f.member_id WHERE f.outcome_id=${row.id} AND f.state='ready' AND (${row.role}='owner' OR (${row.role}='guest' AND f.member_id IS NULL) OR f.member_id=${row.member_id}::uuid) ORDER BY f.created_at,f.id`:[];
  const actions=surveyConfig?[]:openFiles?(row.role==='owner'?baseActions.filter(s=>s==='cancelled'):[]):project?baseActions.filter(s=>s==='declined'||s==='cancelled'):required&&row.role!=='owner'&&!fileRows.length?baseActions.filter(s=>s!=='completed'):baseActions;
  if(['track','manage_track'].includes(b.action)){
   if(!project||(!managed&&row.role!=='guest'))return reply({error:'Tracked request not found'},404);
   let v;try{v=trackingAction(b)}catch(e){return reply({error:e.message},400)}
   const result=await sql`SELECT waitly_tracking_update(${row.id}::uuid,${managed?creator.uid:null}::text,${managed?null:hash}::text,${v.kind}::text,${v.position}::integer,${v.note}::text) AS ok`;
   if(!result[0]?.ok)return reply({error:'This update is not permitted or the activity changed. Refresh and try again.'},409);return reply({ok:true});
  }
  if(['update','manage_update'].includes(b.action)){
   if(!actions.includes(b.status))return reply({error:'This change is not allowed'},409);
   const note=typeof b.note==='string'?b.note.trim():'';
   if(note.length>500)return reply({error:'Note too long'},400);
   if(row.role==='participant'){
    const result=await sql`SELECT waitly_member_update(${hash},${b.status},${note}) AS ok`;
    if(!result[0]?.ok)return reply({error:'Activity changed. Refresh and try again.'},409);
   }else{
    const changed=await sql`WITH updated AS (UPDATE waitly_outcomes SET status=${b.status},updated_at=now(),completed_at=CASE WHEN ${b.status}='completed' THEN now() ELSE NULL END WHERE id=${row.id} AND status=${row.status} RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status,note) SELECT id,${row.role},${b.status},${note} FROM updated RETURNING id) SELECT updated.id FROM updated,logged`;
    if(!changed.length)return reply({error:'Activity changed. Refresh and try again.'},409);
   }
   return reply({ok:true});
  }
  const events=await sql`SELECT e.actor,e.status,e.note,e.created_at,p.name AS participant_name FROM waitly_events e LEFT JOIN waitly_participants p ON p.id=e.participant_id WHERE e.outcome_id=${row.id} AND (${row.role}<>'participant' OR e.participant_id IS NULL OR e.participant_id=${row.member_id}::uuid) ORDER BY e.id DESC LIMIT 100`;
  let participants=[],counts=null,followups=[];
  if(row.completion_rule==='all'){
   const grouped=await sql`SELECT status,count(*)::integer AS count FROM waitly_participants WHERE outcome_id=${row.id} GROUP BY status`;
   counts={pending:0,in_progress:0,completed:0,declined:0,total:0};
   for(const g of grouped){counts[g.status]=g.count;counts.total+=g.count}
   if(row.role==='owner')participants=await sql`SELECT name,status,updated_at FROM waitly_participants WHERE outcome_id=${row.id} ORDER BY name`;
  }
  if(row.role==='owner')followups=await sql`SELECT kind,state,created_at FROM waitly_followups WHERE outcome_id=${row.id} ORDER BY id DESC`;
  const shares=managed&&share_ciphertext?publicShares(openShares(share_ciphertext,process.env.WAITLY_LINK_KEY,creator.uid,row.id)):null;
  let tracking=null;if(project){const items=await sql`SELECT position,title,state,note,updated_at FROM waitly_milestones WHERE outcome_id=${row.id} ORDER BY position`;const history=await sql`SELECT id,actor,kind,position,note,created_at FROM waitly_tracking_events WHERE outcome_id=${row.id} ORDER BY id DESC LIMIT 100`;tracking={project,items,events:history}}
  let survey=null;if(surveyConfig){const active=['pending','in_progress'].includes(row.status)&&!surveyConfig.closed_at,expired=Date.parse(row.deadline)<=Date.now(),open=active&&!expired,audience=row.completion_rule==='all'?'named':'open';survey={questions:surveyConfig.questions,target:surveyConfig.target,relay:audience==='open'&&surveyConfig.relay,outreach:audience==='open'&&surveyConfig.relay&&surveyConfig.outreach_enabled,open,audience,canClose:row.role==='owner'&&active,closeReason:surveyConfig.close_reason||(expired&&active?'expired':row.status==='cancelled'?'cancelled':null)};if(row.role==='owner'){const responses=await sql`SELECT r.answers,r.created_at,p.name AS member_name,(v.source_id IS NOT NULL) AS relayed FROM waitly_survey_responses r LEFT JOIN waitly_participants p ON p.id=r.member_id LEFT JOIN waitly_relay_visits v ON v.outcome_id=r.outcome_id AND v.browser_hash=r.response_hash AND r.member_id IS NULL WHERE r.outcome_id=${row.id} ORDER BY r.created_at,r.id`;const members=audience==='named'?await sql`SELECT p.id,p.name,EXISTS(SELECT 1 FROM waitly_survey_responses r WHERE r.outcome_id=p.outcome_id AND r.member_id=p.id) AS answered FROM waitly_participants p WHERE p.outcome_id=${row.id} ORDER BY p.name`:[];Object.assign(survey,{received:responses.length,analysis:analyzeSurvey(surveyConfig.questions,responses),members,responses,exportAvailable:false});if(managed){try{survey.exportAvailable=mayPublishResearch(await readAccountAccess(sql,creator.uid))}catch{survey.exportAvailable=false}}if(audience==='open'&&managed){const [stats]=await sql`SELECT count(*)::integer AS visits,count(*) FILTER(WHERE v.source_id IS NOT NULL)::integer AS relayed,count(*) FILTER(WHERE v.referral_id IS NOT NULL)::integer AS prepared,count(*) FILTER(WHERE v.passed)::integer AS passed,count(r.id)::integer AS responses,count(r.id) FILTER(WHERE v.source_id IS NOT NULL)::integer AS "relayedResponses" FROM waitly_relay_visits v LEFT JOIN waitly_survey_responses r ON r.outcome_id=v.outcome_id AND r.response_hash=v.browser_hash AND r.member_id IS NULL WHERE v.outcome_id=${row.id}`;survey.relayStats=stats}}else if(row.role==='participant'){survey.submitted=row.member_status==='completed'}}
  const [visual]=await sql`SELECT presentation FROM waitly_presentations WHERE outcome_id=${row.id}`;
  if(shares){shares.canManagePublicPreview=canManageVisualSharing(row,visual?.presentation,shares,surveyConfig);if(shares.canManagePublicPreview)shares.id=row.id;}
  let contentHistory=null,deadlineEditable=false,catalogEditable=false;
  if(managed){
   deadlineEditable=await deadlineEditingReady(sql);
   catalogEditable=catalogKind(visual?.presentation?.kind)&&await catalogEditingReady(sql);
   const [historySchema]=await sql`SELECT to_regclass('public.waitly_content_revisions') IS NOT NULL AS ready`;
   if(historySchema?.ready)contentHistory=await sql`
    SELECT r.id,r.previous_title,r.previous_description,r.title,r.description,r.created_at,
           to_jsonb(r)->'previous_deadline' AS previous_deadline,to_jsonb(r)->'deadline' AS deadline,
           to_jsonb(r)->'previous_products' AS previous_products,to_jsonb(r)->'products' AS products,
           to_jsonb(r)->'previous_file' AS previous_file,to_jsonb(r)->'file' AS file
    FROM public.waitly_content_revisions r JOIN waitly_outcomes o ON o.id=r.outcome_id
    WHERE o.id=${row.id}::uuid AND o.owner_uid=${creator.uid} ORDER BY r.id DESC LIMIT 10`;
  }
  let conversation=null;
  const privateRequest=row.completion_rule==='all'||(!surveyConfig&&!openFiles);
  if(row.mode==='request'&&row.status!=='cancelled'&&privateRequest&&(managed||row.role!=='owner')&&await linkMessagingReady(sql)){
   if(managed&&row.completion_rule==='all'){
    const threads=await sql`SELECT p.id,p.name FROM waitly_participants p JOIN waitly_outcomes o ON o.id=p.outcome_id
     WHERE o.id=${row.id}::uuid AND o.owner_uid=${creator.uid} ORDER BY p.name,p.id`;
    if(threads.length)conversation={threads};
   }else if(managed?shares:row.role==='guest'||row.role==='participant')conversation={threads:null};
  }
  let supportingFile=null;
  if(filesEnabled()&&row.mode==='request'&&row.status!=='cancelled'&&privateRequest&&(managed||row.role!=='owner')
   &&await linkDocumentReady(sql)){
   const [file]=await sql`SELECT filename,byte_size FROM waitly_link_documents WHERE outcome_id=${row.id}::uuid AND state='active'`;
   if(file||managed){
    const canEdit=managed&&['pending','in_progress'].includes(row.status);
    supportingFile={file:file||null,canEdit,extended:canEdit&&await extendedFilesReady(sql)};
   }
  }
  let reminders=null;
  if(managed&&await linkRemindersReady(sql)){
   const [setting]=await sql`SELECT reminders_enabled AS enabled,reminder_hours AS hours FROM waitly_outcomes
    WHERE id=${row.id}::uuid AND owner_uid=${creator.uid}`;
   reminders=setting||null;
  }
  return reply({presentation:visual?.presentation||null,outcome:row,conversation,supportingFile,...(managed?{contentHistory,deadlineEditable,catalogEditable,reminders}:{}),events:(surveyConfig||openFiles)&&row.role!=='owner'?[]:events,actions,participants:surveyConfig?[]:participants,counts:surveyConfig?null:counts,followups,shares,tracking,survey,delivery:required||project?{required,open:openFiles,allowance,enabled:filesEnabled(),extended:filesEnabled()&&await extendedFilesReady(sql),files:fileRows}:null});
 }catch(e){if(e?.code==='WQ001')return reply({error:'Your monthly research creation allowance is reached. See Plans & pricing for usage and upgrade information.'},409);if(e?.code==='WQ002')return reply({error:'This collection cannot accept another response right now. Contact the organizer.'},409);if(e?.code==='23514')return reply({error:'Required submissions or acceptance are missing.'},409);if(e?.status===429)return Response.json({error:e.message},{status:429,headers:{'Cache-Control':'no-store','Retry-After':String(e.retryAfter)}});if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Waitly operation failed:',e?.code||'unknown');return reply({error:'Service unavailable. Try again later.'},503)}
}
