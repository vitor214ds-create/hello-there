CREATE SCHEMA IF NOT EXISTS zb;
REVOKE ALL ON SCHEMA zb FROM public, anon, authenticated;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
SET search_path TO zb,extensions,public;
CREATE TABLE IF NOT EXISTS shops(
 slug TEXT PRIMARY KEY, keyhash TEXT NOT NULL UNIQUE, settings TEXT NOT NULL,
 version BIGINT DEFAULT 1, wa TEXT, verified BIGINT DEFAULT 0, lastsend BIGINT, waerror TEXT
);
CREATE TABLE IF NOT EXISTS sessions(
 hash TEXT PRIMARY KEY, shop TEXT REFERENCES shops(slug) ON DELETE CASCADE, expires BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS expire ON sessions(expires);
CREATE TABLE IF NOT EXISTS visits(
 id TEXT PRIMARY KEY, shop TEXT REFERENCES shops(slug) ON DELETE CASCADE,
 day TEXT NOT NULL, barber TEXT NOT NULL, staff TEXT, service TEXT, price BIGINT,
 start BIGINT NOT NULL, "end" BIGINT NOT NULL CHECK("end">start),
 name TEXT, phone TEXT, status TEXT DEFAULT 'booked' CHECK(status IN ('booked','blocked','done','cancelled')),
 ticket TEXT UNIQUE, EXCLUDE USING gist (shop WITH =, day WITH =, barber WITH =, int8range(start,"end",'[)') WITH &&) WHERE (status<>'cancelled')
);
CREATE INDEX IF NOT EXISTS agenda ON visits(shop,day,barber,start);
CREATE INDEX IF NOT EXISTS history ON visits(day);
CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY, count BIGINT, until BIGINT);
CREATE INDEX IF NOT EXISTS ttl ON limits(until);
CREATE TABLE IF NOT EXISTS replies(id TEXT PRIMARY KEY, recipient TEXT, stamp BIGINT, state TEXT);
CREATE INDEX IF NOT EXISTS repeated ON replies(recipient,stamp);
CREATE INDEX IF NOT EXISTS stale ON replies(stamp);
CREATE TABLE IF NOT EXISTS billing(
 shop TEXT PRIMARY KEY REFERENCES shops(slug), callback TEXT NOT NULL UNIQUE, plan BIGINT NOT NULL,
 subscription TEXT UNIQUE, state TEXT DEFAULT 'pending', valid_until BIGINT DEFAULT 0, paid_at BIGINT DEFAULT 0, last_order TEXT
);
CREATE TABLE IF NOT EXISTS payments(order_id TEXT PRIMARY KEY, shop TEXT NOT NULL, state TEXT NOT NULL);

REVOKE ALL ON ALL TABLES IN SCHEMA zb FROM public,anon,authenticated;
RESET search_path;
