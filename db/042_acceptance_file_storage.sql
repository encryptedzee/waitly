BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_preview_files (
 path text PRIMARY KEY CHECK(path ~ '^waitly-(files|open-files|link-documents)/[0-9a-f-]{36}$'),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 4194304)
);
REVOKE ALL ON public.waitly_preview_files FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.waitly_store_preview_file(p_path text,p_content bytea) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE saved boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(821604925);
 IF (SELECT coalesce(sum(octet_length(content)),0) FROM public.waitly_preview_files)+octet_length(p_content)>67108864 THEN RETURN false; END IF;
 INSERT INTO public.waitly_preview_files(path,content) VALUES(p_path,p_content)
 ON CONFLICT(path) DO NOTHING RETURNING true INTO saved;
 RETURN coalesce(saved,false);
END;
$$;
COMMIT;
