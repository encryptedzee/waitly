export async function updateLinkContent(sql,{id,ownerUid,title,description,deadline=null,updatedAt}){
  const [saved]=await sql`
   WITH current AS (
    SELECT id,title,description,deadline,updated_at FROM waitly_outcomes
    WHERE id=${id}::uuid AND owner_uid=${ownerUid} AND status IN ('pending','in_progress')
    FOR UPDATE
   ), updated AS (
    UPDATE waitly_outcomes o
    SET title=${title},description=${description},deadline=coalesce(${deadline}::timestamptz,c.deadline),
        updated_at=greatest(clock_timestamp(),o.updated_at+interval '1 microsecond')
    FROM current c
    WHERE o.id=c.id AND c.updated_at=${updatedAt}::timestamptz
      AND (c.title,c.description,c.deadline) IS DISTINCT FROM
       (${title}::text,${description}::text,coalesce(${deadline}::timestamptz,c.deadline))
      AND (${deadline}::timestamptz IS NULL OR ${deadline}::timestamptz=c.deadline OR ${deadline}::timestamptz>clock_timestamp())
    RETURNING o.id,o.status,o.title,o.description,o.deadline,o.updated_at
   ), logged AS (
    INSERT INTO waitly_events(outcome_id,actor,status,note)
    SELECT id,'owner',status,'Link content updated by creator' FROM updated RETURNING outcome_id
   ), result AS (
    SELECT u.title,u.description,u.deadline,u.updated_at FROM updated u JOIN logged l ON u.id=l.outcome_id
    UNION ALL
    SELECT c.title,c.description,c.deadline,c.updated_at FROM current c
    WHERE (c.title,c.description,c.deadline)=(${title}::text,${description}::text,coalesce(${deadline}::timestamptz,c.deadline))
   )
   SELECT title,description,deadline,updated_at,
    to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS content_version
   FROM result`;
 return saved||null;
}

export async function deadlineEditingReady(sql){
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_sync_owner_notices(text)') IS NOT NULL AS ready`;
 return schema?.ready===true;
}

export async function catalogEditingReady(sql){
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_catalog_content(jsonb)') IS NOT NULL AS ready`;
 return schema?.ready===true;
}

export async function updateLinkCatalog(sql,{id,ownerUid,updatedAt,products}){
 const edits=JSON.stringify(products);
 const [saved]=await sql`
  WITH current AS (
   SELECT id,status,title,description,deadline,updated_at FROM waitly_outcomes
   WHERE id=${id}::uuid AND owner_uid=${ownerUid} AND status IN ('pending','in_progress')
   FOR UPDATE
  ), catalog AS (
   SELECT p.outcome_id,p.presentation FROM waitly_presentations p JOIN current c ON c.id=p.outcome_id
   WHERE p.presentation->>'kind' IN ('offer','affiliate') FOR UPDATE OF p
  ), edited AS (
   SELECT p.outcome_id,p.presentation->'items' AS previous_items,
    (SELECT jsonb_agg(items.item||coalesce(change.value,'{}'::jsonb) ORDER BY items.position)
     FROM jsonb_array_elements(p.presentation->'items') WITH ORDINALITY AS items(item,position)
     LEFT JOIN LATERAL (
      SELECT value-'index' AS value FROM jsonb_array_elements(${edits}::jsonb) AS changes(value)
      WHERE (value->>'index')::integer=items.position-1
     ) change ON true) AS items
   FROM catalog p
  ), updated AS (
   UPDATE waitly_outcomes o SET updated_at=greatest(clock_timestamp(),o.updated_at+interval '1 microsecond')
   FROM current c JOIN edited e ON e.outcome_id=c.id
   WHERE o.id=c.id AND c.updated_at=${updatedAt}::timestamptz AND e.previous_items IS DISTINCT FROM e.items
   RETURNING o.id,o.status,o.title,o.description,o.deadline,o.updated_at
  ), published AS (
   UPDATE waitly_presentations p SET presentation=jsonb_set(p.presentation,'{items}',e.items)
   FROM updated u JOIN edited e ON e.outcome_id=u.id WHERE p.outcome_id=u.id RETURNING p.outcome_id
  ), revision AS (
   INSERT INTO waitly_content_revisions(
    outcome_id,previous_title,previous_description,title,description,created_at,previous_deadline,deadline,previous_products,products
   )
   SELECT u.id,u.title,u.description,u.title,u.description,u.updated_at,u.deadline,u.deadline,
    waitly_catalog_content(e.previous_items),
    (SELECT jsonb_agg(value||CASE WHEN (e.previous_items->(position::integer-1)->>'photo') IS DISTINCT FROM (e.items->(position::integer-1)->>'photo')
      THEN jsonb_build_object('photoChange',CASE WHEN e.items->(position::integer-1)->>'photo' IS NULL THEN 'removed' WHEN e.previous_items->(position::integer-1)->>'photo' IS NULL THEN 'added' ELSE 'replaced' END)
      ELSE '{}'::jsonb END||CASE WHEN (e.previous_items->(position::integer-1)->>'illustration') IS DISTINCT FROM (e.items->(position::integer-1)->>'illustration')
       THEN jsonb_build_object('illustrationChange',CASE WHEN e.items->(position::integer-1)->>'illustration' IS NULL THEN 'removed' WHEN e.previous_items->(position::integer-1)->>'illustration' IS NULL THEN 'added' ELSE 'replaced' END)
       ELSE '{}'::jsonb END ORDER BY position)
     FROM jsonb_array_elements(waitly_catalog_content(e.items)) WITH ORDINALITY AS details(value,position))
   FROM updated u JOIN published p ON p.outcome_id=u.id JOIN edited e ON e.outcome_id=u.id
   RETURNING outcome_id
  ), logged AS (
   INSERT INTO waitly_events(outcome_id,actor,status,note)
   SELECT u.id,'owner',u.status,'Link products updated by creator'
   FROM updated u JOIN revision r ON r.outcome_id=u.id RETURNING outcome_id
  ), result AS (
   SELECT u.title,u.description,u.deadline,u.updated_at FROM updated u JOIN logged l ON l.outcome_id=u.id
   UNION ALL
   SELECT c.title,c.description,c.deadline,c.updated_at FROM current c JOIN edited e ON e.outcome_id=c.id
   WHERE e.previous_items=e.items
  )
  SELECT title,description,deadline,updated_at,
   to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS content_version
  FROM result`;
 return saved||null;
}
