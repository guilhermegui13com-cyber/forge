CREATE TABLE products (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE sessions (token TEXT PRIMARY KEY, csrf TEXT NOT NULL, owner_tag TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX sessions_expiry ON sessions (expires);
CREATE TABLE attempts (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX attempts_expiry ON attempts (expires);

INSERT INTO products VALUES
('organizador', '{"id":"organizador","name":"Organizador de bancada","image":"organizador.jpg","illustrative":true,"variants":[{"id":"amarelo","name":"Amarelo"},{"id":"preto","name":"Preto"}],"listings":{}}'),
('suporte', '{"id":"suporte","name":"Suporte de celular","image":"suporte.jpg","illustrative":true,"variants":[{"id":"cinza","name":"Cinza"},{"id":"preto","name":"Preto"}],"listings":{}}'),
('vaso', '{"id":"vaso","name":"Vaso espiral","image":"vaso.jpg","illustrative":true,"variants":[{"id":"amarelo","name":"Amarelo"},{"id":"preto","name":"Preto"}],"listings":{}}');
