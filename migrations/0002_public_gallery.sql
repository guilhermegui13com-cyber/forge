CREATE TABLE models (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, image TEXT NOT NULL,
  external_url TEXT NOT NULL, asset_key TEXT, demo_preview INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE retired_assets (asset_key TEXT PRIMARY KEY, ready INTEGER NOT NULL);
CREATE INDEX retired_ready ON retired_assets (ready);

INSERT INTO models (id, name, description, image, external_url, demo_preview)
VALUES ('vaso-exemplo', 'Vaso espiral', 'Modelo ilustrativo do visualizador.', 'vaso.jpg', '', 1);
