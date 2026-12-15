BEGIN;
ALTER TABLE public.waitly_content_revisions
 ADD COLUMN IF NOT EXISTS previous_products jsonb,
 ADD COLUMN IF NOT EXISTS products jsonb;

CREATE OR REPLACE FUNCTION public.waitly_catalog_content(items jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('name',item->>'name','price',item->>'price','detail',item->>'detail')
  ORDER BY position),'[]'::jsonb)
 FROM jsonb_array_elements(items) WITH ORDINALITY AS products(item,position);
$$;
COMMIT;
