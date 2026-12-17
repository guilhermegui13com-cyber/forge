import { Buffer } from 'node:buffer';
import { maxFileBytes, prepareModel } from './stl.js';

function text(value, label, max, required = true) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) {
    throw new Error(label + (required ? ' deve ter de 1 a ' : ' pode ter até ') + max + ' caracteres.');
  }
  return value.trim();
}

function https(value, label) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Malformed URLs use the same validation message. */ }
  throw new Error(label + ' deve ser um endereço HTTPS válido.');
}

export function parseModel(input, previous) {
  const name = text(input?.name, 'O título', 100);
  const description = text(input.description, 'A descrição', 800);
  const imageInput = text(input.image ?? '', 'A miniatura', 2048, false);
  const image = !imageInput || /^[a-z\d][a-z\d._-]*\.(?:png|jpe?g|webp|avif)$/i.test(imageInput)
    ? imageInput : https(imageInput, 'A miniatura');
  const urlInput = text(input.url ?? '', 'O link externo', 2048, previous?.id !== 'vaso-exemplo');
  const url = urlInput ? https(urlInput, 'O link externo') : '';

  if (input.preview === undefined || input.preview === null) {
    return { name, description, image, url, change: input.removePreview === true, geometry: null, thumbnail: null };
  }

  const encoded = input.preview?.data;
  const filename = input.preview?.filename;
  if (typeof filename !== 'string' || filename.length > 255 || !/\.stl$/i.test(filename)) {
    throw new Error('Escolha um arquivo com extensão .stl.');
  }
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(maxFileBytes / 3) * 4) {
    throw new Error('A prévia pode ter até 4 MB.');
  }
  const file = Buffer.from(encoded, 'base64');
  if (file.toString('base64') !== encoded) throw new Error('A prévia não pôde ser lida.');
  return { name, description, image, url, change: true, ...prepareModel(file) };
}
