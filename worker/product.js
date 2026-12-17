import { randomUUID } from 'node:crypto';

const channels = {
  shopee: ['shopee.com.br'],
  mercadoLivre: ['mercadolivre.com.br', 'mercadolibre.com'],
};

function field(value, name, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
    throw new Error(name + ' deve ter de 1 a ' + limit + ' caracteres.');
  }
  return value.trim();
}

function httpsUrl(value, label) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port) return url;
  } catch { /* A malformed URL gets the same validation error. */ }
  throw new Error(label + ' deve ser um endereço HTTPS válido.');
}

function listings(source) {
  const result = {};
  for (const [channel, domains] of Object.entries(channels)) {
    const value = source?.[channel];
    if (value == null || value === '') continue;
    const url = httpsUrl(field(value, channel, 1024), channel);
    if (!domains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) {
      throw new Error('Use um endereço oficial de ' + (channel === 'shopee' ? 'Shopee.' : 'Mercado Livre.'));
    }
    result[channel] = url.href;
  }
  return result;
}

export function validateProduct(input, previous) {
  const name = field(input?.name, 'Nome do produto', 100);
  const imageField = field(input?.image, 'Imagem', 1024);
  const image = /^[a-z\d][a-z\d._-]*\.(?:png|jpe?g|webp|avif)$/i.test(imageField)
    ? imageField : httpsUrl(imageField, 'Imagem').href;
  if (!Array.isArray(input.variants) || !input.variants.length || input.variants.length > 30) {
    throw new Error('Cadastre entre 1 e 30 variações.');
  }
  const names = new Set();
  const ids = new Set();
  const variants = input.variants.map((variant) => {
    const label = field(variant?.name, 'Nome da variação', 60);
    const id = previous?.variants.some((item) => item.id === variant?.id) ? variant.id : randomUUID();
    const nameKey = label.toLocaleLowerCase('pt-BR');
    if (names.has(nameKey) || ids.has(id)) throw new Error('Cada variação precisa ser única.');
    ids.add(id);
    names.add(nameKey);
    return { id, name: label, listings: listings(variant.listings) };
  });
  return { id: previous?.id ?? randomUUID(), name, image, illustrative: input.illustrative === true, listings: listings(input.listings), variants };
}
