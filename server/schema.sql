-- Database del servizio di sincronizzazione (Cloudflare D1).
-- I dati del diario arrivano già cifrati dal telefono: qui ci sono solo testi illeggibili.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  auth_hash TEXT NOT NULL,
  created INTEGER NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created INTEGER NOT NULL,
  last_used INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS records (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  iv TEXT NOT NULL,
  data TEXT NOT NULL,
  t INTEGER NOT NULL,
  del INTEGER NOT NULL DEFAULT 0,
  s INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS records_sync ON records (user_id, s);
