import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial } from 'three';

export const layers = 92;
export const segments = 80;
export const layerHeight = 0.026;
const height = layers * layerHeight;

export function vaseRadius(angle, y) {
  const t = y / height;
  const belly = 0.47 * Math.exp(-((t - 0.32) ** 2) / 0.066);
  const lip = 0.11 * t ** 12;
  const flute = 0.082 * Math.cos(7 * angle - 9 * t);
  const ribs = 0.004 * Math.cos(2 * Math.PI * y / layerHeight);
  return 0.60 + belly + lip + flute + ribs;
}

export function createVase(solid = false) {
  const positions = [];
  const steps = solid ? 92 : layers * 3;
  function point(i, j, inner = false) {
    const angle = 2 * Math.PI * i / segments;
    const y = j * height / steps;
    const radius = vaseRadius(angle, y) - (inner ? 0.085 : 0);
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  }
  const triangle = (a, b, c) => positions.push(...a, ...b, ...c);
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < segments; i++) {
      const a = point(i, j);
      const b = point(i + 1, j);
      const c = point(i + 1, j + 1);
      const d = point(i, j + 1);
      triangle(a, c, b);
      triangle(a, d, c);
    }
  }
  if (solid) {
    for (let j = 2; j < steps; j++) {
      for (let i = 0; i < segments; i++) {
        const a = point(i, j, true);
        const b = point(i + 1, j, true);
        const c = point(i + 1, j + 1, true);
        const d = point(i, j + 1, true);
        triangle(a, b, c);
        triangle(a, c, d);
      }
    }
    for (let i = 0; i < segments; i++) {
      triangle([0, 0, 0], point(i, 0), point(i + 1, 0));
      triangle([0, 2 * height / steps, 0], point(i + 1, 2, true), point(i, 2, true));
      const a = point(i, steps);
      const b = point(i + 1, steps);
      const c = point(i + 1, steps, true);
      const d = point(i, steps, true);
      triangle(a, c, b);
      triangle(a, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function sampleVaseMesh() {
  return new Mesh(createVase(true), new MeshStandardMaterial({ side: DoubleSide }));
}
