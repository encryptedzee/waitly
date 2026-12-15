export async function updateLinkContent(sql,{id,ownerUid,title,description,updatedAt}){
  const [saved]=await sql`
   WITH current AS (
    SELECT id,title,description,updated_at FROM waitly_outcomes
    WHERE id=${id}::uuid AND owner_uid=${ownerUid} AND status IN ('pending','in_progress')
    FOR UPDATE
   ), updated AS (
    UPDATE waitly_outcomes o
    SET title=${title},description=${description},updated_at=greatest(clock_timestamp(),o.updated_at+interval '1 microsecond')
    FROM current c
    WHERE o.id=c.id AND c.updated_at=${updatedAt}::timestamptz
      AND (c.title,c.description) IS DISTINCT FROM (${title}::text,${description}::text)
    RETURNING o.id,o.status,o.title,o.description,o.updated_at
   ), logged AS (
    INSERT INTO waitly_events(outcome_id,actor,status,note)
    SELECT id,'owner',status,'Link content updated by creator' FROM updated RETURNING outcome_id
   ), result AS (
    SELECT u.title,u.description,u.updated_at FROM updated u JOIN logged l ON u.id=l.outcome_id
    UNION ALL
    SELECT c.title,c.description,c.updated_at FROM current c
    WHERE (c.title,c.description)=(${title}::text,${description}::text)
   )
   SELECT title,description,updated_at,
    to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS content_version
   FROM result`;
 return saved||null;
}
