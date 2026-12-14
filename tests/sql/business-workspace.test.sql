BEGIN;
INSERT INTO waitly_business_profiles(owner_uid,profile) VALUES ('neon:business-fixture','{"name":"Fixture","type":"affiliate","description":"Test brand","website":""}');
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM waitly_business_profiles WHERE owner_uid='neon:business-fixture') THEN RAISE EXCEPTION 'Missing profile'; END IF;
 BEGIN
 INSERT INTO waitly_business_profiles(owner_uid,profile) VALUES ('invalid','{"name":"Invalid","type":"admin","description":"Test"}');
 RAISE EXCEPTION 'Invalid owner accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
