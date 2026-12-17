import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';

const parameters = { N: 2 ** 15, r: 8, p: 3, maxmem: 40 * 1024 * 1024 };
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export const normalizeEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';

function hash(password, salt) {
  return scryptSync(password, salt, 64, parameters);
}

export function provision(email, password) {
  email = normalizeEmail(email);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== 'string' || password.length < 15 || password.length > 128) {
    throw new Error('Informe um e-mail válido e uma senha de 15 a 128 caracteres.');
  }
  const salt = newToken();
  return { email, salt, hash: hash(password, salt).toString('hex') };
}

export function readCredential(secret) {
  try {
    const credential = JSON.parse(Buffer.from(secret, 'base64url').toString('utf8'));
    if (/^[a-f0-9]{64}$/.test(credential.salt) && /^[a-f0-9]{128}$/.test(credential.hash) &&
      typeof credential.email === 'string') return credential;
  } catch { /* The site remains public before the sole owner account is provisioned. */ }
  return null;
}

export function validCredentials(credential, email, password) {
  const key = hash(password, credential.salt);
  return timingSafeEqual(key, Buffer.from(credential.hash, 'hex')) && normalizeEmail(email) === credential.email;
}
