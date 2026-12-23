CREATE INDEX IF NOT EXISTS sessions_shop_idx ON zb.sessions(shop);
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name='zb_wa_key_v1') THEN
  PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32),'base64'),'zb_wa_key_v1','ZBarberPlus WhatsApp encryption');
 END IF;
END;
$$;
