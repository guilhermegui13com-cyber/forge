import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { provision } from '../worker/credentials.js';

try {
  const { email, password } = JSON.parse(readFileSync(0, 'utf8'));
  const secret = Buffer.from(JSON.stringify(provision(email, password))).toString('base64url');
  if (process.argv.includes('--remote')) {
    const config = '.wrangler.production.json';
    if (!readFileSync(config, 'utf8')) throw new Error('Gere a configuração de produção primeiro.');
    const result = spawnSync(process.execPath, [
      'node_modules/wrangler/bin/wrangler.js', 'secret', 'put', 'FORGE_OWNER_CREDENTIAL', '--config', config,
    ], { input: secret, stdio: ['pipe', 'inherit', 'inherit'] });
    if (result.status !== 0) throw new Error('A configuração do segredo no Cloudflare falhou.');
  } else {
    // This file holds the owner verifier, never the plaintext password.
    writeFileSync('.dev.vars', 'FORGE_OWNER_CREDENTIAL=' + secret + '\n', { mode: 0o600 });
  }
  console.log('Conta do responsável configurada. Sessões anteriores serão invalidadas.');
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Use o comando de provisionamento do README.' : error.message);
  process.exitCode = 1;
}
