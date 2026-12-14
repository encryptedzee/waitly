BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_business_profiles(
 owner_uid text PRIMARY KEY CHECK(length(owner_uid) BETWEEN 6 AND 125 AND owner_uid LIKE 'neon:%'),
 profile jsonb NOT NULL CHECK(jsonb_typeof(profile)='object' AND octet_length(profile::text)<=12000 AND profile->>'type' IN ('affiliate','business','independent') AND length(profile->>'name') BETWEEN 1 AND 120 AND length(profile->>'description') BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.waitly_business_profiles FROM PUBLIC;
COMMIT;
