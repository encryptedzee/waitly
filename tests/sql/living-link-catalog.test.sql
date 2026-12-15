DO $$
DECLARE snapshot jsonb;
BEGIN
 snapshot:=waitly_catalog_content('[
  {"name":"First product","price":"USD 24","detail":"Current details","photo":"opaque","affiliateUrl":"https://example.test"},
  {"name":"Second product","price":"","detail":""}
 ]'::jsonb);
 IF snapshot IS DISTINCT FROM '[
  {"name":"First product","price":"USD 24","detail":"Current details"},
  {"name":"Second product","price":"","detail":""}
 ]'::jsonb THEN
  RAISE EXCEPTION 'Product revision snapshots must preserve order and editable text only';
 END IF;
 IF waitly_catalog_content('[]'::jsonb) IS DISTINCT FROM '[]'::jsonb THEN
  RAISE EXCEPTION 'Empty catalog projection must be an empty array';
 END IF;
END;
$$;
