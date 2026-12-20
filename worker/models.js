import { authorized, limited } from './auth.js';
import { parseModel } from './modelInput.js';

const limit = limited(6 * 1024 * 1024);
const retiredDelay = 20 * 60 * 1000;

function output(row, previews = false) {
  const base = '/api/models/' + row.id;
  return {
    id: row.id, name: row.name, description: row.description, image: row.image, url: row.external_url,
    thumbnail: previews && row.asset_key ? base + '/thumbnail?v=' + row.revision : null,
    geometry: (previews && row.asset_key) || row.demo_preview ? base + '/preview?v=' + row.revision : null,
  };
}

const lookup = (env, id) => env.DB.prepare('SELECT * FROM models WHERE id = ?').bind(id).first();
const retire = (db, key, ready) => db.prepare('INSERT OR REPLACE INTO retired_assets VALUES (?, ?)').bind(key, ready);

export async function cleanAssets(env) {
  if (!env.PREVIEWS) return;
  const db = env.DB;
  const { results } = await db.prepare(`
    SELECT asset_key FROM retired_assets
    WHERE ready <= ? AND asset_key NOT IN (SELECT asset_key FROM models WHERE asset_key IS NOT NULL)
    ORDER BY ready LIMIT 20
  `).bind(Date.now()).all();
  for (const { asset_key: key } of results) {
    try {
      await env.PREVIEWS.delete([key + '/mesh', key + '/thumbnail']);
      await db.prepare('DELETE FROM retired_assets WHERE asset_key = ?').bind(key).run();
    } catch {
      // A later scheduled run retries failed object removals.
    }
  }
}

async function save(context, previous) {
  const input = await context.req.json();
  if (input?.preview != null && !context.env.PREVIEWS) {
    return context.json({ error: 'Cadastre o link externo do modelo para usar o acervo gratuito.' }, 400);
  }
  let model;
  try {
    model = parseModel(input, previous);
  } catch (error) {
    return context.json({ error: error.message }, 400);
  }

  const { name, description, image, url, change, geometry, thumbnail } = model;
  const env = context.env;
  const db = env.DB;
  const id = previous?.id ?? crypto.randomUUID();
  const staged = geometry ? id + '/' + crypto.randomUUID() : null;
  const key = change ? staged : previous?.asset_key ?? null;
  const demo = change ? 0 : previous?.demo_preview ?? 0;
  const revision = (previous?.revision ?? 0) + 1;

  if (staged) {
    await retire(db, staged, Date.now() + retiredDelay).run();
    const uploads = await Promise.allSettled([
      env.PREVIEWS.put(staged + '/mesh', geometry),
      env.PREVIEWS.put(staged + '/thumbnail', thumbnail),
    ]);
    if (uploads.some(result => result.status === 'rejected')) {
      await retire(db, staged, Date.now()).run();
      context.executionCtx.waitUntil(cleanAssets(env));
      throw new Error('Falha ao armazenar a prévia do acervo.');
    }
  }

  const actions = [previous
    ? db.prepare(`UPDATE models SET name = ?, description = ?, image = ?, external_url = ?, asset_key = ?,
        demo_preview = ?, revision = ? WHERE id = ? AND revision = ?`)
      .bind(name, description, image, url, key, demo, revision, id, previous.revision)
    : db.prepare(`INSERT INTO models (name, description, image, external_url, asset_key, demo_preview, revision, id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(name, description, image, url, key, demo, revision, id)];
  // Leave staged assets tracked until their new catalog pointer is committed.
  if (staged) actions.push(db.prepare(`DELETE FROM retired_assets WHERE asset_key = ?
    AND EXISTS (SELECT 1 FROM models WHERE asset_key = ?)`).bind(staged, staged));
  if (previous?.asset_key && previous.asset_key !== key) actions.push(retire(db, previous.asset_key, Date.now()));
  const [saved] = await db.batch(actions);
  context.executionCtx.waitUntil(cleanAssets(env));
  if (!saved.meta.changes) return context.json({ error: 'O modelo mudou. Reabra o cadastro para salvar novamente.' }, 409);
  return context.json(output({ id, name, description, image, external_url: url, asset_key: key, demo_preview: demo, revision }, !!env.PREVIEWS), previous ? 200 : 201);
}

async function getObject(context, thumbnail) {
  const env = context.env;
  const row = await lookup(env, context.req.param('id'));
  if (!row) return context.body(null, 404);
  if (!thumbnail && row.demo_preview) {
    const demo = await env.ASSETS.fetch(new URL('/models/vaso-demo.stl', context.req.url));
    if (!demo.ok) return context.body(null, 404);
    return context.body(demo.body, 200, { 'Content-Type': 'application/octet-stream' });
  }
  if (!env.PREVIEWS || !row.asset_key) return context.body(null, 404);
  const file = await env.PREVIEWS.get(row.asset_key + (thumbnail ? '/thumbnail' : '/mesh'));
  if (!file) return context.body(null, 404);
  return context.body(file.body, 200, { 'Content-Type': thumbnail ? 'image/png' : 'application/octet-stream' });
}

export function registerModels(api) {
  api.get('/models', async context => {
    const { results } = await context.env.DB.prepare('SELECT * FROM models ORDER BY rowid').all();
    return context.json(results.map(row => output(row, !!context.env.PREVIEWS)));
  });
  api.get('/owner/model-options', authorized, context => context.json({ upload: !!context.env.PREVIEWS }));
  api.get('/models/:id/preview', context => getObject(context, false));
  api.get('/models/:id/thumbnail', context => getObject(context, true));
  api.post('/owner/models', authorized, limit, context => save(context));
  api.put('/owner/models/:id', authorized, limit, async context => {
    const previous = await lookup(context.env, context.req.param('id'));
    if (!previous) return context.json({ error: 'Modelo não encontrado.' }, 404);
    return save(context, previous);
  });
  api.delete('/owner/models/:id', authorized, async context => {
    const env = context.env;
    const db = env.DB;
    const previous = await lookup(env, context.req.param('id'));
    if (!previous) return context.json({ error: 'Modelo não encontrado.' }, 404);
    const actions = [db.prepare('DELETE FROM models WHERE id = ? AND revision = ?').bind(previous.id, previous.revision)];
    if (previous.asset_key) actions.push(retire(db, previous.asset_key, Date.now()));
    const [deleted] = await db.batch(actions);
    context.executionCtx.waitUntil(cleanAssets(env));
    if (!deleted.meta.changes) return context.json({ error: 'O modelo mudou. Tente novamente.' }, 409);
    return context.body(null, 204);
  });
}
