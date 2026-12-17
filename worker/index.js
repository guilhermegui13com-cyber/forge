import { Hono } from 'hono';
import { validateProduct } from './product.js';
import { authorized, limited, mutationOrigin, registerAuth } from './auth.js';
import { registerModels, cleanAssets } from './models.js';

const api = new Hono().basePath('/api');
api.use('*', async (context, next) => {
  context.header('Cache-Control', 'no-store');
  context.header('X-Content-Type-Options', 'nosniff');
  context.header('X-Frame-Options', 'DENY');
  context.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  await next();
});
api.use('*', mutationOrigin);
registerAuth(api);
registerModels(api);

api.get('/products', async context => {
  const { results } = await context.env.DB.prepare('SELECT data FROM products ORDER BY rowid').all();
  return context.json(results.map(row => JSON.parse(row.data)));
});

async function saveProduct(context, previous) {
  const input = await context.req.json();
  let product;
  try {
    product = validateProduct(input, previous);
  } catch (error) {
    return context.json({ error: error.message }, 400);
  }

  const db = context.env.DB;
  const data = JSON.stringify(product);
  if (previous) {
    const saved = await db.prepare('UPDATE products SET data = ? WHERE id = ?').bind(data, product.id).run();
    if (!saved.meta.changes) return context.json({ error: 'Produto não encontrado.' }, 404);
  } else {
    await db.prepare('INSERT INTO products VALUES (?, ?)').bind(product.id, data).run();
  }
  return context.json(product, previous ? 200 : 201);
}

api.post('/owner/products', authorized, limited(48 * 1024), context => saveProduct(context));
api.put('/owner/products/:id', authorized, limited(48 * 1024), async context => {
  const row = await context.env.DB.prepare('SELECT data FROM products WHERE id = ?').bind(context.req.param('id')).first();
  if (!row) return context.json({ error: 'Produto não encontrado.' }, 404);
  return saveProduct(context, JSON.parse(row.data));
});
api.delete('/owner/products/:id', authorized, async context => {
  const result = await context.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(context.req.param('id')).run();
  if (!result.meta.changes) return context.json({ error: 'Produto não encontrado.' }, 404);
  return context.body(null, 204);
});

api.notFound(context => context.json({ error: 'Recurso indisponível.' }, 404));
api.onError((error, context) => {
  if (error instanceof SyntaxError) return context.json({ error: 'JSON inválido.' }, 400);
  console.error(error.message);
  return context.json({ error: 'O servidor não conseguiu concluir a solicitação.' }, 500);
});

export default {
  fetch(request, env, execution) {
    return new URL(request.url).pathname.startsWith('/api/')
      ? api.fetch(request, env, execution)
      : env.ASSETS.fetch(request);
  },
  async scheduled(controller, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(Date.now()),
      env.DB.prepare('DELETE FROM attempts WHERE expires <= ?').bind(Date.now()),
    ]);
    await cleanAssets(env);
  },
};
