import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';
import { digest, newToken, readCredential, validCredentials } from './credentials.js';

const sessionSeconds = 8 * 60 * 60;
const rateWindow = 15 * 60 * 1000;
const methodGets = new Set(['GET', 'HEAD']);

export const limited = (maxSize) => bodyLimit({
  maxSize,
  onError: context => context.json({ error: 'Dados da solicitação muito grandes.' }, 413),
});

function cookie(context) {
  const secure = new URL(context.req.url).protocol === 'https:';
  return { name: secure ? '__Host-forge_session' : 'forge_session', options: { httpOnly: true, secure, sameSite: 'Strict', path: '/' } };
}

async function session(context) {
  const token = getCookie(context, cookie(context).name);
  const credential = context.get('credential');
  if (!credential || !token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const hashed = digest(token);
  const row = await context.env.DB.prepare('SELECT csrf FROM sessions WHERE token = ? AND owner_tag = ? AND expires > ?')
    .bind(hashed, digest(credential.hash), Date.now()).first();
  return row ? { token: hashed, csrf: row.csrf } : null;
}

export async function mutationOrigin(context, next) {
  if (!methodGets.has(context.req.method)) {
    const url = new URL(context.req.url);
    const trusted = url.protocol === 'https:' || ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    const contentType = context.req.header('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (!trusted || context.req.header('Origin') !== url.origin || contentType !== 'application/json') {
      return context.json({ error: 'Origem ou formato da solicitação inválido.' }, 403);
    }
  }
  await next();
}

export async function authorized(context, next) {
  const current = await session(context);
  if (!current) return context.json({ error: 'Entre na conta para continuar.' }, 401);
  if (!methodGets.has(context.req.method) && context.req.header('X-Forge-CSRF') !== current.csrf) {
    return context.json({ error: 'Validação da sessão falhou. Recarregue o painel.' }, 403);
  }
  context.set('session', current);
  await next();
}

export function registerAuth(api) {
  api.use('/owner/*', async (context, next) => {
    context.set('credential', readCredential(context.env.FORGE_OWNER_CREDENTIAL));
    await next();
  });
  api.get('/owner/session', authorized, context => context.json({ csrf: context.get('session').csrf }));
  api.post('/owner/login', limited(4096), async context => {
    const credential = context.get('credential');
    if (!credential) return context.json({ error: 'Conta do responsável ainda não configurada.' }, 503);
    const { email, password } = (await context.req.json()) ?? {};
    if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 128) {
      return context.json({ error: 'Informe e-mail e senha válidos.' }, 400);
    }
    const now = Date.now();
    const db = context.env.DB;
    const ip = 'ip:' + (context.req.header('CF-Connecting-IP') || 'local');
    const reserve = db.prepare(`INSERT INTO attempts VALUES (?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        count = CASE WHEN expires <= ? THEN 1 ELSE count + 1 END,
        expires = CASE WHEN expires <= ? THEN excluded.expires ELSE expires END
      WHERE expires <= ? OR count < ?`);
    const update = (key, limit) => reserve.bind(key, now + rateWindow, now, now, now, limit);
    const client = await update(ip, 6).run();
    const global = client.meta.changes ? await update('global', 20).run() : null;
    if (!global?.meta.changes) {
      context.header('Retry-After', '900');
      return context.json({ error: 'Muitas tentativas. Aguarde 15 minutos.' }, 429);
    }
    if (!validCredentials(credential, email, password)) {
      return context.json({ error: 'E-mail ou senha incorretos.' }, 401);
    }
    const old = await session(context);
    const token = newToken();
    const csrf = newToken();
    const actions = [
      db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').bind(digest(token), csrf, digest(credential.hash), now + sessionSeconds * 1000),
    ];
    if (old) actions.push(db.prepare('DELETE FROM sessions WHERE token = ?').bind(old.token));
    await db.batch(actions);
    const { name, options } = cookie(context);
    setCookie(context, name, token, { ...options, maxAge: sessionSeconds });
    return context.json({ csrf });
  });
  api.post('/owner/logout', authorized, async context => {
    await context.env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(context.get('session').token).run();
    const { name, options } = cookie(context);
    deleteCookie(context, name, options);
    return context.body(null, 204);
  });
}
