import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { provision, provisionRandom } from '../worker/credentials.js';

try {
  const { email, password } = JSON.parse(readFileSync(0, 'utf8'));
  if (process.argv.includes('--remote')) {
    const generated = provisionRandom(email);
    const secret = Buffer.from(JSON.stringify(generated.credential)).toString('base64url');
    const config = '.wrangler.production.json';
    if (!readFileSync(config, 'utf8')) throw new Error('Gere a configuração de produção primeiro.');
    const folder = join(process.env.LOCALAPPDATA ?? process.env.HOME, 'ForgeStoreBR');
    mkdirSync(folder, { recursive: true });
    const access = join(folder, 'acesso-producao-' + Date.now() + '.txt');
    writeFileSync(access, 'E-mail: ' + generated.credential.email + '\nSenha: ' + generated.password + '\n', { mode: 0o600, flag: 'wx' });
    const result = spawnSync(process.execPath, [
      'node_modules/wrangler/bin/wrangler.js', 'secret', 'put', 'FORGE_OWNER_CREDENTIAL', '--config', config,
    ], { input: secret, stdio: ['pipe', 'inherit', 'inherit'] });
    if (result.status !== 0) throw new Error('A configuração do segredo no Cloudflare falhou.');
    console.log('Acesso gerado em: ' + access);
  } else {
    // This file holds the owner verifier, never the plaintext password.
    const secret = Buffer.from(JSON.stringify(provision(email, password))).toString('base64url');
    writeFileSync('.dev.vars', 'FORGE_OWNER_CREDENTIAL=' + secret + '\n', { mode: 0o600 });
  }
  console.log('Conta do responsável configurada. Sessões anteriores serão invalidadas.');
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Use o comando de provisionamento do README.' : error.message);
  process.exitCode = 1;
}
