import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, SphereGeometry, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FinishName } from './finishes';
import type { Piece } from './furnish';

/** Adds a shape of one finish. The shapes of one finish are joined into a single mesh later, so a furnished flat stays light to draw. */
export type Add = (finish: FinishName, geo: BufferGeometry) => void;

/** One piece of furniture, in simple shapes. In here the piece stands at 0,0 with its back to -z. */
export function buildPiece(p: Piece, add: Add) {
  const at = new Matrix4().makeRotationY((p.turn * Math.PI) / 2).setPosition(p.x, 0, p.z);
  const { w, d, h } = p;
  const put = (f: FinishName, g: BufferGeometry, x: number, y: number, z: number) => { g.translate(x, y, z); g.applyMatrix4(at); add(f, g); };
  const box = (f: FinishName, sx: number, sy: number, sz: number, x: number, y: number, z: number) => put(f, new BoxGeometry(sx, sy, sz), x, y, z);
  const soft = (f: FinishName, sx: number, sy: number, sz: number, x: number, y: number, z: number, r = 0.06) => put(f, new RoundedBoxGeometry(sx, sy, sz, 3, Math.min(r, sx / 2.1, sy / 2.1, sz / 2.1)), x, y, z);
  const rod = (f: FinishName, r1: number, r2: number, len: number, x: number, y: number, z: number, n = 16) => put(f, new CylinderGeometry(r1, r2, len, n), x, y, z);
  const back = -d / 2, front = d / 2;

  switch (p.kind) {
    case 'sofa': {
      const arm = 0.18, seat = w - arm * 2, n = w > 1.8 ? 3 : 2;
      soft('sofa', w, 0.24, d - 0.05, 0, 0.24, 0); soft('sofa', w, 0.62, 0.24, 0, 0.5, back + 0.13, 0.09);
      for (const s of [-1, 1]) soft('sofa', arm, 0.48, d - 0.04, s * (w / 2 - arm / 2), 0.36, 0, 0.07);
      for (let i = 0; i < n; i++) { const x = -seat / 2 + (seat / n) * (i + 0.5); soft('sofa', seat / n - 0.02, 0.17, d - 0.34, x, 0.43, 0.09, 0.07); soft('sofa', seat / n - 0.03, 0.4, 0.17, x, 0.66, back + 0.31, 0.08); }
      for (const s of [-1, 1]) soft('cushion', 0.4, 0.38, 0.13, s * (seat / 2 - 0.2), 0.68, back + 0.45, 0.06);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod('walnut', 0.022, 0.016, 0.12, sx * (w / 2 - 0.12), 0.06, sz * (d / 2 - 0.12), 8);
      break;
    }
    case 'coffee':
      soft('birch', w, 0.045, d, 0, h - 0.02, 0, 0.02); box('birch', w - 0.16, 0.025, d - 0.14, 0, 0.14, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod('walnut', 0.02, 0.016, h - 0.04, sx * (w / 2 - 0.07), (h - 0.04) / 2, sz * (d / 2 - 0.07), 8);
      box('books2', 0.24, 0.03, 0.17, -0.12, h + 0.02, 0.02); box('books3', 0.21, 0.025, 0.15, -0.11, h + 0.047, 0.02); rod('ceramic', 0.05, 0.04, 0.09, w / 2 - 0.2, h + 0.045, 0);
      break;
    case 'rug': box('rug', w, 0.012, d, 0, 0.008, 0); break;
    case 'tv':
      soft('walnut', w, 0.36, d, 0, 0.28, 0, 0.02);
      for (let i = 0; i < 3; i++) box('birch', w / 3 - 0.03, 0.29, 0.02, -w / 3 + (i * w) / 3, 0.28, front + 0.001);
      box('black', w * 0.72, w * 0.41, 0.04, 0, 0.62 + w * 0.205, back + 0.06); box('screen', w * 0.7, w * 0.39, 0.01, 0, 0.62 + w * 0.205, back + 0.085);
      box('black', 0.3, 0.02, 0.18, 0, 0.47, back + 0.14); box('black', 0.05, 0.16, 0.03, 0, 0.55, back + 0.08);
      break;
    case 'dining': {
      const td = 0.82;
      soft('walnut', w, 0.05, td, 0, h - 0.025, 0, 0.02);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('walnut', 0.06, h - 0.05, 0.06, sx * (w / 2 - 0.09), (h - 0.05) / 2, sz * (td / 2 - 0.08));
      rod('ceramic', 0.13, 0.08, 0.07, 0, h + 0.035, 0, 24); for (const [x, z] of [[-0.04, 0.03], [0.05, 0], [0, -0.05]]) put('cushion', new SphereGeometry(0.04, 12, 8), x, h + 0.08, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * w * 0.24, z = sz * (d / 2 - 0.23); soft('linen', 0.42, 0.06, 0.42, x, 0.45, z, 0.025); soft('birch', 0.42, 0.4, 0.035, x, 0.74, z + sz * 0.2, 0.015); for (const a of [-1, 1]) for (const b of [-1, 1]) rod('birch', 0.017, 0.014, 0.43, x + a * 0.17, 0.215, z + b * 0.17, 8); }
      break;
    }
    case 'shelf': {
      for (const s of [-1, 1]) box('birch', 0.025, h, d, s * (w / 2 - 0.0125), h / 2, 0);
      box('birch', w, h, 0.012, 0, h / 2, back + 0.006);
      for (let i = 0; i < 6; i++) {
        const y = 0.05 + (i * (h - 0.08)) / 5; box('birch', w - 0.05, 0.025, d, 0, y, 0);
        if (i < 5) for (let k = 0; k < 9; k++) { if ((k * 3 + i * 5) % 7 < 2) continue; const bh = 0.2 + ((k * 7 + i * 3) % 5) * 0.018; box((['books', 'books2', 'books3', 'linen'] as const)[(k + i * 2) % 4], 0.045, bh, d * 0.62, -w / 2 + 0.1 + k * 0.058, y + 0.0125 + bh / 2, -0.03); }
      }
      break;
    }
    case 'plant': {
      const pot = h * 0.28, r = w * 0.36;
      rod('pot', r, r * 0.72, pot, 0, pot / 2, 0, 24); rod('soil', r * 0.92, r * 0.92, 0.01, 0, pot + 0.002, 0, 24);
      for (let i = 0; i < 5; i++) { const g = new CylinderGeometry(0.008, 0.012, h * 0.45, 6); g.translate(0, h * 0.22, 0); g.rotateZ(0.16 + i * 0.05); g.rotateY(i * 1.26); put('leaf', g, 0, pot, 0); }
      for (let i = 0; i < 20; i++) { const g = new IcosahedronGeometry(1, 1), s = w * (0.2 + (i % 4) * 0.035); g.scale(s * 0.42, s * 0.1, s); g.translate(0, 0, s * 0.8); g.rotateX(-0.5 - (i % 5) * 0.16); g.rotateY(i * 2.4); put('leaf', g, 0, pot + h * (0.2 + (i / 20) * 0.42), 0); }
      break;
    }
    case 'bed': {
      soft('walnut', w, 0.26, d, 0, 0.2, 0, 0.03); soft('walnut', w + 0.02, h, 0.07, 0, h / 2, back + 0.035, 0.03);
      soft('linen', w - 0.05, 0.22, d - 0.12, 0, 0.42, 0.03, 0.08); soft('duvet', w + 0.02, 0.17, d * 0.66, 0, 0.5, front - d * 0.33 - 0.01, 0.07); soft('linen', w + 0.03, 0.06, 0.3, 0, 0.585, front - d * 0.66 + 0.1, 0.03);
      for (let i = 0, n = w > 1.2 ? 2 : 1; i < n; i++) { const x = n === 1 ? 0 : (i ? 1 : -1) * w * 0.24; const g = new RoundedBoxGeometry(w > 1.2 ? w * 0.42 : 0.6, 0.15, 0.42, 3, 0.07); g.rotateX(0.35); put('linen', g, x, 0.62, back + 0.3); }
      break;
    }
    case 'bedside':
      soft('birch', w, h, d, 0, h / 2, 0, 0.02); box('walnut', w - 0.05, 0.17, 0.01, 0, h * 0.7, front); box('walnut', w - 0.05, 0.17, 0.01, 0, h * 0.29, front);
      rod('steel', 0.05, 0.06, 0.015, 0, h + 0.008, 0); rod('steel', 0.008, 0.008, 0.22, 0, h + 0.12, 0, 8); rod('shade', 0.07, 0.11, 0.16, 0, h + 0.3, 0, 24);
      break;
    case 'wardrobe': {
      const n = Math.max(2, Math.round(w / 0.6));
      box('birch', w, h, d - 0.03, 0, h / 2, -0.015);
      for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); box('cupboard', w / n - 0.012, h - 0.12, 0.022, x, h / 2 + 0.03, front - 0.011); rod('steel', 0.008, 0.008, 0.3, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), h / 2, front + 0.012, 8); }
      break;
    }
    case 'desk':
      soft('birch', w, 0.035, d, 0, h - 0.018, 0, 0.012); for (const s of [-1, 1]) box('walnut', 0.035, h - 0.035, d - 0.06, s * (w / 2 - 0.05), (h - 0.035) / 2, 0);
      box('black', 0.34, 0.012, 0.23, 0, h + 0.006, 0.04); { const g = new BoxGeometry(0.34, 0.22, 0.01); g.rotateX(-0.25); put('screen', g, 0, h + 0.115, -0.1); }
      rod('steel', 0.06, 0.07, 0.015, w / 2 - 0.16, h + 0.008, -0.08); rod('steel', 0.008, 0.008, 0.3, w / 2 - 0.16, h + 0.15, -0.08, 8); rod('shade', 0.05, 0.09, 0.1, w / 2 - 0.16, h + 0.33, -0.08, 20);
      break;
    case 'counter': {
      const n = Math.max(2, Math.round(w / 0.6)), u = w / n;
      box('black', w, 0.1, d - 0.08, 0, 0.05, -0.03); box('cupboard', w, 0.75, d - 0.04, 0, 0.475, -0.02); soft('stone', w, 0.04, d + 0.02, 0, h - 0.03, 0.005, 0.008);
      for (let i = 0; i < n; i++) { const x = -w / 2 + u * (i + 0.5); box('cupboard', u - 0.01, 0.72, 0.02, x, 0.47, front - 0.01); rod('steel', 0.006, 0.006, 0.001, x, 0.8, front, 6); box('steel', u * 0.45, 0.012, 0.018, x, 0.76, front + 0.012); }
      const sink = -w / 2 + Math.min(0.55, w * 0.28), hob = w / 2 - Math.min(0.55, w * 0.28);
      box('steel', 0.5, 0.012, 0.38, sink, h - 0.006, 0.02); box('black', 0.42, 0.013, 0.3, sink, h - 0.005, 0.02); rod('steel', 0.012, 0.012, 0.26, sink, h + 0.12, back + 0.09, 10); box('steel', 0.02, 0.018, 0.17, sink, h + 0.25, back + 0.165);
      box('black', 0.56, 0.018, 0.44, hob, h, 0.02); for (const sx of [-1, 1]) { rod('steel', 0.085, 0.085, 0.014, hob + sx * 0.14, h + 0.016, 0.0, 24); rod('black', 0.05, 0.05, 0.02, hob + sx * 0.14, h + 0.022, 0.0, 20); }
      if (p.upper) {
        box('splash', w, 0.55, 0.012, 0, h + 0.265, back + 0.006); box('cupboard', w, 0.68, 0.33, 0, 1.79, back + 0.165);
        for (let i = 0; i < n; i++) { const x = -w / 2 + u * (i + 0.5); box('birch', u - 0.01, 0.66, 0.02, x, 1.79, back + 0.34); box('steel', u * 0.4, 0.012, 0.016, x, 1.5, back + 0.358); }
        box('lamp', w - 0.2, 0.012, 0.03, 0, 1.443, back + 0.2);
      }
      rod('ceramic', 0.045, 0.045, 0.13, 0.05, h + 0.06, back + 0.14); rod('birch', 0.05, 0.05, 0.16, -0.08, h + 0.075, back + 0.14);
      break;
    }
    case 'fridge':
      soft('steel', w, h, d - 0.04, 0, h / 2, -0.02, 0.02); box('black', w - 0.02, 0.008, 0.012, 0, h * 0.66, front - 0.038); for (const [y, l] of [[h * 0.8, 0.34], [h * 0.45, 0.5]]) rod('black', 0.011, 0.011, l, -w / 2 + 0.07, y, front + 0.005, 10);
      break;
    case 'cabinet':
      soft('birch', w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0, 0.015); for (const s of [-1, 1]) { box('cupboard', w / 2 - 0.02, h - 0.2, 0.015, (s * w) / 4, 0.12 + (h - 0.12) / 2, front); for (const z of [-1, 1]) rod('walnut', 0.018, 0.013, 0.13, s * (w / 2 - 0.07), 0.065, z * (d / 2 - 0.06), 8); }
      rod('ceramic', 0.05, 0.075, 0.2, w * 0.25, h + 0.1, 0, 20); box('books2', 0.2, 0.05, 0.14, -w * 0.2, h + 0.025, 0);
      break;
    case 'toilet': {
      soft('ceramic', w - 0.02, 0.36, 0.17, 0, 0.6, back + 0.09, 0.03); soft('ceramic', w - 0.01, 0.03, 0.18, 0, 0.79, back + 0.09, 0.012);
      const bowl = new CylinderGeometry(0.19, 0.12, 0.4, 28); bowl.scale(1, 1, 1.25); put('ceramic', bowl, 0, 0.2, 0.08); const seat = new CylinderGeometry(0.195, 0.195, 0.035, 28); seat.scale(1, 1, 1.25); put('ceramic', seat, 0, 0.42, 0.08);
      rod('steel', 0.02, 0.02, 0.012, 0, 0.81, back + 0.09);
      break;
    }
    case 'basin':
      soft('birch', w, 0.42, d, 0, 0.56, 0, 0.015); soft('ceramic', w + 0.01, 0.1, d + 0.01, 0, h - 0.05, 0, 0.03); { const g = new CylinderGeometry(1, 0.8, 0.02, 28); g.scale(w * 0.34, 1, d * 0.32); put('steel', g, 0, h - 0.006, 0.03); }
      rod('steel', 0.013, 0.013, 0.16, 0, h + 0.07, back + 0.06, 10); box('steel', 0.022, 0.018, 0.12, 0, h + 0.145, back + 0.11); box('birch', w * 0.95, 0.78, 0.02, 0, 1.52, back + 0.01); box('mirror', w * 0.88, 0.72, 0.006, 0, 1.52, back + 0.024);
      break;
    case 'shower':
      soft('ceramic', w, 0.07, d, 0, 0.035, 0, 0.02); box('glass', w, 1.9, 0.01, 0, 1.02, front - 0.01); for (const s of [-1, 1]) box('steel', 0.02, 1.9, 0.02, s * (w / 2 - 0.01), 1.02, front - 0.01);
      rod('steel', 0.01, 0.01, 1.1, 0, 1.5, back + 0.04, 10); box('steel', 0.02, 0.02, 0.28, 0, 2.05, back + 0.17); rod('steel', 0.1, 0.1, 0.015, 0, 2.03, back + 0.3, 28); box('steel', 0.18, 0.05, 0.04, 0, 1.05, back + 0.04);
      break;
    case 'chair':
      soft('cushion', w - 0.08, 0.09, d - 0.1, 0, 0.42, 0.03, 0.04); soft('birch', w - 0.04, 0.4, 0.04, 0, 0.62, back + 0.04, 0.02); for (const s of [-1, 1]) { box('birch', 0.04, 0.04, d - 0.04, s * (w / 2 - 0.02), 0.58, 0); for (const z of [-1, 1]) box('birch', 0.035, 0.57, 0.035, s * (w / 2 - 0.02), 0.285, z * (d / 2 - 0.04)); }
      break;
  }
}
