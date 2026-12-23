CREATE TABLE IF NOT EXISTS shops(
 slug TEXT PRIMARY KEY, keyhash TEXT NOT NULL UNIQUE, settings TEXT NOT NULL,
 version INTEGER DEFAULT 1, wa TEXT, verified INTEGER DEFAULT 0, lastsend INTEGER, waerror TEXT
);
CREATE TABLE IF NOT EXISTS sessions(
 hash TEXT PRIMARY KEY, shop TEXT REFERENCES shops(slug) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS expire ON sessions(expires);
CREATE TABLE IF NOT EXISTS visits(
 id TEXT PRIMARY KEY, shop TEXT REFERENCES shops(slug) ON DELETE CASCADE,
 day TEXT NOT NULL, barber TEXT NOT NULL, staff TEXT, service TEXT, price INTEGER,
 start INTEGER NOT NULL, end INTEGER NOT NULL CHECK(end>start),
 name TEXT, phone TEXT, status TEXT DEFAULT 'booked' CHECK(status IN ('booked','blocked','done','cancelled')),
 ticket TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS agenda ON visits(shop,day,barber,start);
CREATE INDEX IF NOT EXISTS history ON visits(day);
CREATE TRIGGER IF NOT EXISTS no_overlap BEFORE INSERT ON visits
 WHEN EXISTS(SELECT 1 FROM visits WHERE shop=NEW.shop AND day=NEW.day AND barber=NEW.barber
 AND status!='cancelled' AND start<NEW.end AND end>NEW.start)
 BEGIN SELECT RAISE(ABORT,'SLOT_BUSY'); END;
CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY, count INTEGER, until INTEGER);
CREATE INDEX IF NOT EXISTS ttl ON limits(until);
CREATE TABLE IF NOT EXISTS replies(id TEXT PRIMARY KEY, recipient TEXT, stamp INTEGER, state TEXT);
CREATE INDEX IF NOT EXISTS repeated ON replies(recipient,stamp);
CREATE INDEX IF NOT EXISTS stale ON replies(stamp);
CREATE TABLE IF NOT EXISTS billing(
 shop TEXT PRIMARY KEY REFERENCES shops(slug), callback TEXT NOT NULL UNIQUE, plan INTEGER NOT NULL,
 subscription TEXT UNIQUE, state TEXT DEFAULT 'pending', valid_until INTEGER DEFAULT 0, paid_at INTEGER DEFAULT 0, last_order TEXT
);
CREATE TABLE IF NOT EXISTS payments(order_id TEXT PRIMARY KEY, shop TEXT NOT NULL, state TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS intents(
 slug TEXT PRIMARY KEY, callback TEXT UNIQUE NOT NULL, keyhash TEXT UNIQUE NOT NULL,
 settings TEXT NOT NULL, plan INTEGER NOT NULL, expires INTEGER NOT NULL,
 subscription TEXT UNIQUE, valid_until INTEGER, last_order TEXT
);
CREATE TRIGGER IF NOT EXISTS activate_intent AFTER UPDATE OF subscription ON intents
WHEN OLD.subscription IS NULL AND NEW.subscription IS NOT NULL
BEGIN
 INSERT INTO shops(slug,keyhash,settings) VALUES(NEW.slug,NEW.keyhash,NEW.settings);
 INSERT INTO billing(shop,callback,plan,subscription,state,valid_until,last_order)
 VALUES(NEW.slug,NEW.callback,NEW.plan,NEW.subscription,'trial',NEW.valid_until,NEW.last_order);
 DELETE FROM intents WHERE slug=NEW.slug;
END;
