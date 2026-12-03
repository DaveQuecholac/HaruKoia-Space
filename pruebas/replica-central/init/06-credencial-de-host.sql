-- Pareja sala+token del host (H7 / F2). No la replica PowerSync.

CREATE TABLE IF NOT EXISTS credencial_de_host (
  sala TEXT PRIMARY KEY,
  token_de_host TEXT NOT NULL UNIQUE
);
