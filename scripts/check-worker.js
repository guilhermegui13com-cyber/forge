import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { provision } from '../worker/credentials.js';

const portReservation = createServer().listen(0, '127.0.0.1');
await once(portReservation, 'listening');
const { port } = portReservation.address();
await new Promise(resolve => portReservation.close(resolve));
const origin = 'http://127.0.0.1:' + port;
const path = mkdtempSync(join(tmpdir(), 'forge-worker-'));
const state = join(path, 'state');
const envFile = join(path, 'worker.vars');
const cli = 'node_modules/wrangler/bin/wrangler.js';
const email = 'fixture@example.test';
const password = randomBytes(24).toString('hex');
const credential = Buffer.from(JSON.stringify(provision(email, password))).toString('base64url');
writeFileSync(envFile, 'FORGE_OWNER_CREDENTIAL=' + credential + '\n', { mode: 0o600 });
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
let worker;

async function start() {
  worker = spawn(process.execPath, [cli, 'dev', '--local', '--port', String(port), '--persist-to', state,
    '--env-file', envFile, '--show-interactive-dev-session=false'], {
    env, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32',
  });
  let output = '';
  worker.stdout.on('data', chunk => { output += chunk; });
  worker.stderr.on('data', chunk => { output += chunk; });
  for (let retry = 0; retry < 100; retry++) {
    if (worker.exitCode !== null) break;
    try {
      if ((await fetch(origin + '/api/products')).ok) return;
    } catch { /* The dev server can take a few seconds to start. */ }
    await sleep(200);
  }
  throw new Error('Worker local não iniciou.\n' + output.replaceAll(credential, '[credencial]'));
}

async function stop() {
  if (!worker || worker.exitCode !== null) return;
  const done = once(worker, 'exit');
  if (process.platform === 'win32') spawnSync('taskkill.exe', ['/T', '/F', '/PID', String(worker.pid)]);
  else process.kill(-worker.pid, 'SIGTERM');
  await done;
}

const api = (route, method = 'GET', input, extra = {}) => fetch(origin + '/api' + route, {
  method,
  headers: { ...(method === 'GET' ? {} : { Origin: origin, 'Content-Type': 'application/json' }), ...extra },
  body: method === 'GET' ? undefined : JSON.stringify(input ?? {}),
});
const ascii = Buffer.from('solid test\nfacet normal 0 0 1\n outer loop\n vertex 0 0 0\n vertex 2 0 0\n vertex 0 1 1\n endloop\nendfacet\nendsolid test\n');
const binary = Buffer.alloc(134);
binary.write('solid binary header');
binary.writeUInt32LE(1, 80);
[0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 1].forEach((value, index) => binary.writeFloatLE(value, 84 + index * 4));
const file = data => ({ filename: 'preview.stl', data: data.toString('base64') });
const model = { name: 'Peça de teste', description: 'Amostra descartável', image: 'vaso.jpg', url: 'https://example.com/model' };

async function checkBrowser() {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1140, height: 830 } });
    const geometryRequests = [];
    page.on('request', request => {
      if (/\/api\/models\/[^/]+\/preview\?/.test(request.url())) geometryRequests.push(request.url());
    });
    await page.goto(origin + '/#painel');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha').fill(password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.getByRole('button', { name: 'Gerenciar acervo' }).click();
    await page.getByRole('button', { name: 'Novo modelo' }).click();
    await page.getByLabel('Título').fill('Modelo do painel');
    await page.getByLabel('Descrição').fill('Descrição do acervo.');
    await page.getByLabel(/Miniatura/).fill('vaso.jpg');
    await page.getByLabel(/Link externo/).fill(model.url);
    await page.getByRole('button', { name: 'Publicar modelo' }).click();
    await page.getByText('Modelo publicado na galeria.').waitFor();
    await page.getByRole('link', { name: 'Galeria 3D', exact: true }).click();
    await page.getByRole('button', { name: 'Modelo do painel', exact: true }).click();
    assert.equal(await page.getByRole('link', { name: 'Abrir link do modelo' }).getAttribute('href'), model.url);
    assert.equal(await page.getByRole('button', { name: 'Girar modelo' }).count(), 0);
    assert.equal(geometryRequests.length, 0);
    await page.goto(origin + '/#painel');
    await page.getByRole('button', { name: 'Gerenciar acervo' }).click();
    await page.getByRole('button', { name: 'Editar modelo Modelo do painel' }).click();
    await page.getByLabel(/Prévia STL opcional/).setInputFiles({ name: 'fixture.stl', buffer: binary, mimeType: 'application/octet-stream' });
    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    await page.getByText('Modelo publicado na galeria.').waitFor();
    await page.getByRole('link', { name: 'Galeria 3D', exact: true }).click();
    await page.getByRole('button', { name: 'Modelo do painel', exact: true }).click();
    assert.equal(geometryRequests.length, 0);
    const geometryResponse = page.waitForResponse(response => /\/preview\?/.test(response.url()) && response.ok());
    await page.getByRole('button', { name: 'Girar modelo' }).click();
    await geometryResponse;
    await page.getByRole('button', { name: 'Aproximar' }).click();
    assert.equal(geometryRequests.length, 1);
    await page.goto(origin + '/#painel');
    await page.getByRole('button', { name: 'Gerenciar acervo' }).click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Remover modelo Modelo do painel' }).click();
    await page.getByText('Modelo removido da galeria.').waitFor();
    await page.goto(origin + '/#galeria');
    await page.getByRole('heading', { name: 'A Forge em 360°' }).waitFor();
    await page.getByRole('button', { name: 'Vaso espiral' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Modelo do painel' }).count(), 0);
    console.log('Chromium: cadastro do link, upload opcional, carregamento sob demanda, zoom e remoção pelo painel aprovados.');
  } finally {
    await browser.close();
  }
}

try {
  const migration = spawnSync(process.execPath, [cli, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { env, encoding: 'utf8' });
  assert.equal(migration.status, 0, migration.stdout + migration.stderr);
  await start();
  assert.equal((await fetch(origin + '/')).status, 200);
  assert.equal((await (await api('/products')).json()).length, 3);
  const demo = (await (await api('/models')).json()).find(entry => entry.id === 'vaso-exemplo');
  assert.equal((await fetch(origin + demo.geometry)).status, 200);
  assert.equal((await api('/owner/products', 'POST', {})).status, 401);
  assert.equal((await api('/owner/models', 'POST', model)).status, 401);
  assert.equal((await api('/owner/login', 'POST', { email, password: 'wrong' })).status, 401);
  const login = await api('/owner/login', 'POST', { email, password });
  assert.equal(login.status, 200, await login.clone().text());
  const setCookie = login.headers.get('Set-Cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  const Cookie = setCookie.split(';')[0];
  const session = await login.json();
  const csrf = { Cookie, 'X-Forge-CSRF': session.csrf };
  assert.equal((await api('/owner/models', 'POST', model, { Cookie })).status, 403);
  assert.equal((await api('/owner/models', 'POST', model, { ...csrf, Origin: 'https://example.test' })).status, 403);
  assert.equal((await api('/owner/models', 'POST', { ...model, url: 'javascript:alert(1)' }, csrf)).status, 400);
  assert.equal((await api('/owner/models', 'POST', { ...model, preview: file(Buffer.from('bad stl')) }, csrf)).status, 400);
  assert.equal((await api('/owner/models', 'POST', { ...model, preview: file(Buffer.alloc(4 * 1024 * 1024 + 1)) }, csrf)).status, 400);
  assert.equal((await (await api('/models')).json()).length, 1);

  const created = await api('/owner/models', 'POST', model, csrf);
  assert.equal(created.status, 201, await created.clone().text());
  const entry = await created.json();
  assert.equal(entry.geometry, null);
  assert.equal(entry.image, model.image);
  assert.equal(entry.url, model.url);

  const withAscii = await api('/owner/models/' + entry.id, 'PUT', { ...model, image: '', preview: file(ascii) }, csrf);
  assert.equal(withAscii.status, 200, await withAscii.clone().text());
  const updated = await withAscii.json();
  const thumbnail = await fetch(origin + updated.thumbnail);
  assert.equal(thumbnail.headers.get('Content-Type'), 'image/png');
  const mesh = await fetch(origin + updated.geometry);
  assert.equal(Buffer.from(await mesh.arrayBuffer()).readUInt32LE(80), 1);

  const withBinary = await api('/owner/models', 'POST', { ...model, name: 'Binário', preview: file(binary) }, csrf);
  assert.equal(withBinary.status, 201, await withBinary.clone().text());
  const binaryEntry = await withBinary.json();
  const product = await api('/owner/products', 'POST', {
    name: 'Teste', image: 'vaso.jpg', variants: [{ name: 'Amarelo' }], listings: {},
  }, csrf);
  assert.equal(product.status, 201);
  const saved = await product.json();

  await stop();
  await start();
  assert.equal((await api('/owner/session', 'GET', undefined, { Cookie })).status, 200);
  assert.equal((await fetch(origin + binaryEntry.geometry)).status, 200);
  assert((await (await api('/products')).json()).some(product => product.id === saved.id));
  assert.equal((await api('/owner/models/' + entry.id, 'PUT', { ...model, description: 'Editada', removePreview: true }, csrf)).status, 200);
  assert.equal((await fetch(origin + updated.geometry)).status, 404);
  assert.equal((await api('/owner/models/' + binaryEntry.id, 'DELETE', {}, csrf)).status, 204);
  assert.equal((await fetch(origin + binaryEntry.geometry)).status, 404);
  if (process.argv.includes('--browser')) await checkBrowser();
  assert.equal((await api('/owner/logout', 'POST', {}, csrf)).status, 204);
  assert.equal((await api('/owner/session', 'GET', undefined, { Cookie })).status, 401);
  let limited;
  for (let i = 0; i < 5; i++) limited = await api('/owner/login', 'POST', { email, password: 'wrong' });
  assert.equal(limited.status, 429);
  console.log('Workers local: migrações, D1, R2, catálogo, sessão, CSRF, limitação, links, STL ASCII/binário, rejeições, edição e exclusão aprovados.');
} finally {
  await stop();
  await sleep(300);
  rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
}
