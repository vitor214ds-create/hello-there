CREATE TABLE IF NOT EXISTS zb.intents(
 slug text PRIMARY KEY, callback text UNIQUE NOT NULL, keyhash text UNIQUE NOT NULL,
 settings text NOT NULL, plan bigint NOT NULL, expires bigint NOT NULL,
 subscription text UNIQUE, valid_until bigint, last_order text
);
ALTER TABLE zb.intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON zb.intents FROM public, anon, authenticated;
CREATE OR REPLACE FUNCTION zb.activate_intent() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 INSERT INTO zb.shops(slug,keyhash,settings) VALUES(NEW.slug,NEW.keyhash,NEW.settings);
 INSERT INTO zb.billing(shop,callback,plan,subscription,state,valid_until,last_order)
 VALUES(NEW.slug,NEW.callback,NEW.plan,NEW.subscription,'trial',NEW.valid_until,NEW.last_order);
 DELETE FROM zb.intents WHERE slug=NEW.slug;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER activate_intent AFTER UPDATE OF subscription ON zb.intents
FOR EACH ROW WHEN (OLD.subscription IS NULL AND NEW.subscription IS NOT NULL)
EXECUTE FUNCTION zb.activate_intent();
