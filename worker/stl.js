import { PNG } from 'pngjs';
import { Buffer } from 'node:buffer';

export const maxFileBytes = 4 * 1024 * 1024;
const maxTriangles = 65_000;
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const invalid = () => new Error('O arquivo precisa conter um STL binário ou ASCII válido.');
const triangleLimit = () => new Error('A prévia STL pode ter até 65 mil triângulos.');

function coordinates(values) {
  if (values.some(v => !Number.isFinite(v) || Math.abs(v) > 1e12)) throw invalid();
  return values;
}

function asciiVertices(file) {
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(file).split(/\r\n|\n|\r/);
  let index = 0;
  function line() {
    while (index < lines.length) {
      const value = lines[index++].trim();
      if (value) return value;
    }
    return '';
  }

  function vector(row, prefix) {
    const tokens = row.split(/\s+/);
    const offset = prefix === 'vertex' ? 1 : 2;
    if (tokens.slice(0, offset).join(' ') !== prefix || tokens.length !== offset + 3) throw invalid();
    const values = tokens.slice(offset);
    if (values.some(value => value.length > 48 || !decimal.test(value))) throw invalid();
    return coordinates(values.map(Number));
  }

  function expect(expected) {
    if (line().replace(/\s+/g, ' ') !== expected) throw invalid();
  }

  const vertices = [];
  if (!/^solid(?:\s|$)/.test(line())) throw invalid();
  for (let next = line(); !/^endsolid(?:\s|$)/.test(next); next = line()) {
    if (vertices.length >= maxTriangles * 9) throw triangleLimit();
    vector(next, 'facet normal');
    expect('outer loop');
    for (let vertex = 0; vertex < 3; vertex++) vertices.push(...vector(line(), 'vertex'));
    expect('endloop');
    expect('endfacet');
  }
  if (line()) throw invalid();
  return vertices;
}

function readVertices(file) {
  const count = file.length >= 84 ? file.readUInt32LE(80) : 0;
  if (file.length !== 84 + count * 50) {
    try {
      return asciiVertices(file);
    } catch (error) {
      if (error instanceof TypeError) throw invalid();
      throw error;
    }
  }
  if (count > maxTriangles) throw triangleLimit();
  const vertices = new Float64Array(count * 9);
  for (let i = 0; i < count; i++) {
    const offset = 84 + i * 50;
    const values = coordinates(Array.from({ length: 12 }, (_, j) => file.readFloatLE(offset + j * 4)));
    vertices.set(values.slice(3), i * 9);
  }
  return vertices;
}

function cross(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function triangleNormal(vertices, i) {
  return cross(
    vertices[i + 3] - vertices[i], vertices[i + 4] - vertices[i + 1], vertices[i + 5] - vertices[i + 2],
    vertices[i + 6] - vertices[i], vertices[i + 7] - vertices[i + 1], vertices[i + 8] - vertices[i + 2],
  );
}

export function prepareModel(file) {
  if (!file.length) throw invalid();
  if (file.length > maxFileBytes) throw new Error('A prévia excede 4 MB.');
  const vertices = readVertices(file);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], vertices[i]);
    max[axis] = Math.max(max[axis], vertices[i]);
  }
  const span = Math.max(...max.map((end, axis) => end - min[axis]));
  if (!Number.isFinite(span) || span <= 0) throw invalid();

  const normalized = new Float32Array(vertices.length);
  for (let i = 0; i < vertices.length; i += 3) {
    const centered = (axis) => (vertices[i + axis] - (max[axis] + min[axis]) / 2) / span;
    // Most CAD exporters use Z up. The viewer and thumbnail use Y up.
    normalized.set([centered(0), centered(2), -centered(1)], i);
  }

  const geometry = Buffer.alloc(84 + normalized.length / 9 * 50);
  geometry.write('Forge 3D preview');
  let count = 0;
  const visible = [];
  for (let i = 0; i < normalized.length; i += 9) {
    const normal = triangleNormal(normalized, i);
    const length = Math.hypot(...normal);
    if (length === 0) continue;
    const offset = 84 + count++ * 50;
    normal.forEach((component, axis) => geometry.writeFloatLE(component / length, offset + axis * 4));
    for (let j = 0; j < 9; j++) geometry.writeFloatLE(normalized[i + j], offset + 12 + j * 4);
    visible.push(i);
  }
  if (!count) throw new Error('O STL não tem triângulos com área para exibir.');
  geometry.writeUInt32LE(count, 80);
  return {
    geometry: geometry.subarray(0, 84 + count * 50),
    thumbnail: thumbnail(normalized, visible),
  };
}

function thumbnail(vertices, triangles) {
  const width = 320;
  const height = 210;
  const image = new PNG({ width, height });
  const depth = new Float32Array(width * height).fill(-Infinity);
  for (let i = 0; i < image.data.length; i += 4) image.data.set([25, 26, 29, 255], i);

  const projected = new Float32Array(vertices.length);
  const s = Math.sin(0.62);
  const c = Math.cos(0.62);
  const elevation = 0.39;
  for (let i = 0; i < vertices.length; i += 3) {
    const [x, y, z] = vertices.subarray(i, i + 3);
    const front = s * x + c * z;
    projected[i] = c * x - s * z;
    projected[i + 1] = Math.sin(elevation) * front - Math.cos(elevation) * y;
    projected[i + 2] = Math.sin(elevation) * y + Math.cos(elevation) * front;
  }

  const min = [Infinity, Infinity];
  const max = [-Infinity, -Infinity];
  for (let i = 0; i < projected.length; i += 3) {
    for (let axis = 0; axis < 2; axis++) {
      min[axis] = Math.min(min[axis], projected[i + axis]);
      max[axis] = Math.max(max[axis], projected[i + axis]);
    }
  }
  const scale = 0.8 * Math.min(width / (max[0] - min[0]), height / (max[1] - min[1]));
  for (let i = 0; i < projected.length; i += 3) {
    projected[i] = width / 2 + scale * (projected[i] - (max[0] + min[0]) / 2);
    projected[i + 1] = height / 2 + scale * (projected[i + 1] - (max[1] + min[1]) / 2);
  }

  // Bound thumbnail raster work even for files with many overlapping faces.
  let budget = 5_000_000;
  for (const i of triangles) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = projected.subarray(i, i + 9);
    const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const right = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
    const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const bottom = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(area) < 0.01) continue;
    budget -= (right - left + 1) * (bottom - top + 1);
    if (budget < 0) break;
    const normal = triangleNormal(vertices, i);
    const brightness = 0.38 + 0.62 * Math.abs((-0.35 * normal[0] + 0.78 * normal[1] + 0.5 * normal[2]) / Math.hypot(...normal));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const u = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / area;
        const v = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / area;
        const w = 1 - u - v;
        if (Math.min(u, v, w) < 0) continue;
        const z = u * az + v * bz + w * cz;
        const pixel = y * width + x;
        if (z <= depth[pixel]) continue;
        depth[pixel] = z;
        image.data[pixel * 4] = 255 * brightness;
        image.data[pixel * 4 + 1] = 209 * brightness;
        image.data[pixel * 4 + 2] = 25 * brightness;
      }
    }
  }
  return PNG.sync.write(image);
}
