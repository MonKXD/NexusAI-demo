import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Material, type Texture } from 'three';

// Paint, wood, tile and fabric for the walk inside a flat. Every texture is drawn here on a canvas: no pictures are downloaded.
// A texture stands for a real size in metres (`metres`), so planks and tiles are the right size whatever they cover.

export interface Finish { mat: MeshStandardMaterial; metres: number }
export type FinishName = 'oak' | 'marble' | 'slate' | 'deck' | 'white' | 'cream' | 'sage' | 'blue' | 'clay' | 'ceiling' | 'wallTile' | 'splash' | 'trim' | 'door' | 'walnut' | 'birch' | 'sofa' | 'cushion' | 'linen' | 'duvet' | 'curtain' | 'rug' | 'stone' | 'cupboard' | 'steel' | 'black' | 'screen' | 'ceramic' | 'leaf' | 'pot' | 'soil' | 'mirror' | 'shade' | 'lamp' | 'books' | 'books2' | 'books3' | 'glass' | 'rim' | 'blob';

const SIZE = 512;
function rng(seed: number) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }
const css = (c: Color) => `#${c.getHexString()}`;
const shade = (hex: number, k: number) => { const c = new Color(hex); return k >= 0 ? c.lerp(new Color(0xffffff), k) : c.lerp(new Color(0x000000), -k); };

function canvas(draw: (g: CanvasRenderingContext2D, n: number) => void, size = SIZE): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) draw(g, size);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
  return t;
}

const wood = (base: number, planks: number, seed: number) => canvas((g, n) => {
  const r = rng(seed), h = n / planks;
  for (let i = 0; i < planks; i++) {
    const joint = r() * n;
    for (const part of [0, 1]) {
      g.save(); g.beginPath(); g.rect(part ? joint : 0, i * h, part ? n - joint : joint, h); g.clip();
      g.fillStyle = css(shade(base, (r() - 0.5) * 0.22)); g.fillRect(0, i * h, n, h);
      for (let k = 0; k < 26; k++) { // the grain
        const y = i * h + r() * h, a = 1 + r() * 3, f = r() * 6;
        g.strokeStyle = r() < 0.7 ? 'rgba(60,30,10,0.09)' : 'rgba(255,235,205,0.10)'; g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath(); for (let x = 0; x <= n; x += 16) g.lineTo(x, y + Math.sin((x / n) * Math.PI * 2 + f) * a); g.stroke();
      }
      g.restore();
    }
    g.fillStyle = 'rgba(40,20,8,0.45)'; g.fillRect(0, i * h, n, 1.5); g.fillRect(joint, i * h, 1.5, h);
  }
});
const tiles = (base: number, across: number, grout: string, seed: number, vein = false) => canvas((g, n) => {
  const r = rng(seed), s = n / across;
  for (let i = 0; i < across; i++) for (let j = 0; j < across; j++) { g.fillStyle = css(shade(base, (r() - 0.5) * 0.07)); g.fillRect(i * s, j * s, s, s); }
  if (vein) for (let k = 0; k < 22; k++) { g.strokeStyle = `rgba(120,110,100,${0.05 + r() * 0.1})`; g.lineWidth = 0.6 + r() * 2; let x = r() * n, y = r() * n; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 8; q++) { x += (r() - 0.3) * 60; y += (r() - 0.4) * 60; g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = grout; g.lineWidth = 2.5;
  for (let i = 0; i <= across; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, n); g.moveTo(0, i * s); g.lineTo(n, i * s); g.stroke(); }
});
const speckle = (base: number, amount: number, dots: number, seed: number) => canvas((g, n) => {
  const r = rng(seed);
  g.fillStyle = css(new Color(base)); g.fillRect(0, 0, n, n);
  for (let i = 0; i < dots; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${amount * r()})` : `rgba(255,255,255,${amount * r()})`; const s = 1 + r() * 2.5; g.fillRect(r() * n, r() * n, s, s); }
}, 256);
const weave = (base: number, seed: number) => canvas((g, n) => {
  const r = rng(seed);
  g.fillStyle = css(new Color(base)); g.fillRect(0, 0, n, n);
  for (let i = 0; i < n; i += 4) for (let j = 0; j < n; j += 4) { const k = ((i + j) / 4) % 2 ? 0.05 : -0.05; g.fillStyle = css(shade(base, k + (r() - 0.5) * 0.08)); g.fillRect(i, j, 4, 4); }
}, 256);
const carpet = () => canvas((g, n) => {
  const r = rng(77);
  g.fillStyle = '#b9ab95'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#7d6b57'; g.lineWidth = 9; g.strokeRect(24, 24, n - 48, n - 48);
  g.strokeStyle = '#8f7f6a'; g.lineWidth = 3; g.strokeRect(42, 42, n - 84, n - 84);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = 85 + i * 114, y = 85 + j * 114; g.beginPath(); g.moveTo(x, y - 32); g.lineTo(x + 32, y); g.lineTo(x, y + 32); g.lineTo(x - 32, y); g.closePath(); g.stroke(); }
  for (let i = 0; i < 22000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)'; g.fillRect(r() * n, r() * n, 2, 2); }
});
/** A dark rim that fades inwards: the soft shade where a floor or ceiling meets the walls. */
const rim = () => canvas((g, n) => {
  g.clearRect(0, 0, n, n);
  for (const [x0, y0, x1, y1] of [[0, 0, n * 0.14, 0], [n, 0, n * 0.86, 0], [0, 0, 0, n * 0.14], [0, n, 0, n * 0.86]]) { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(35,25,15,0.22)'); q.addColorStop(1, 'rgba(35,25,15,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); }
}, 256);
/** A soft dark patch, for the shade under furniture. */
const blob = () => canvas((g, n) => {
  g.clearRect(0, 0, n, n); g.filter = 'blur(14px)'; g.fillStyle = 'rgba(25,16,8,0.6)'; g.fillRect(n * 0.13, n * 0.13, n * 0.74, n * 0.74); g.filter = 'none';
}, 128);
/** What is outside the windows: sky, haze and a plain skyline. It stands for no real place. */
const view = () => canvas((g, n) => {
  const r = rng(9), q = g.createLinearGradient(0, 0, 0, n);
  q.addColorStop(0, '#5d95d2'); q.addColorStop(0.35, '#a8cbea'); q.addColorStop(0.56, '#f2ead9'); q.addColorStop(1, '#e6decd'); g.fillStyle = q; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26; i++) { const x = r() * n, y = n * (0.12 + r() * 0.28), s = 20 + r() * 50; const c = g.createRadialGradient(x, y, 0, x, y, s); c.addColorStop(0, 'rgba(255,255,255,0.5)'); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; for (const dx of [-n, 0, n]) { g.setTransform(1, 0, 0, 0.35, dx, y * 0.65); g.fillRect(x - s, y - s, s * 2, s * 2); } g.setTransform(1, 0, 0, 1, 0, 0); }
  for (const [tone, top, count] of [['#c3cbd2', 0.13, 34], ['#a3aeb6', 0.09, 26]] as const) for (let i = 0; i < count; i++) {
    const w = 12 + r() * 30, h = n * top * (0.3 + r()), x = (i / count) * n; g.fillStyle = tone; g.fillRect(x, n * 0.6 - h, w, h + 4);
    g.fillStyle = 'rgba(255,255,255,0.3)'; for (let y = n * 0.6 - h + 5; y < n * 0.6 - 4; y += 6) for (let k = x + 3; k < x + w - 3; k += 5) g.fillRect(k, y, 2, 3);
  }
  const land = g.createLinearGradient(0, n * 0.6, 0, n); land.addColorStop(0, '#8b9f88'); land.addColorStop(1, '#3c5a34'); g.fillStyle = land; g.fillRect(0, n * 0.6, n, n * 0.4);
  for (let i = 0; i < 5200; i++) { // treetops, small and pale far away, larger and darker near
    const k = i / 5200, x = r() * n, y = n * (0.602 + 0.4 * k * k), s = 1.6 + k * 11, c = new Color(0x9caf9b).lerp(new Color([0x47693d, 0x557a45, 0x3d6040][i % 3]), Math.min(1, 0.15 + k * 1.1));
    g.fillStyle = css(shade(c.getHex(), -0.25)); g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, 0, 7); g.fill(); // each crown: shade, body, light from the left
    g.fillStyle = css(c); g.beginPath(); g.ellipse(x - s * 0.08, y - s * 0.14, s * 0.88, s * 0.66, 0, 0, 7); g.fill();
    g.fillStyle = css(shade(c.getHex(), 0.07)); g.beginPath(); g.ellipse(x - s * 0.28, y - s * 0.32, s * 0.45, s * 0.3, 0, 0, 7); g.fill();
  }
}, 1024);

/** Every finish used inside a flat. Made once per visit and thrown away when you leave. */
export function makeFinishes() {
  const owned: (Material | Texture)[] = [];
  const mk = (map: Texture | null, metres: number, o: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}): Finish => { const mat = new MeshStandardMaterial({ map, roughness: 0.8, ...o }); owned.push(mat); if (map && !owned.includes(map)) owned.push(map); return { mat, metres }; };
  const plain = (color: number, roughness = 0.6, metalness = 0, more: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => mk(null, 1, { color, roughness, metalness, ...more });
  // every wall shares one faint grain, coloured by its paint
  let grain: Texture | null = null;
  const paint = (hex: number) => mk((grain ??= speckle(0xffffff, 0.028, 2500, 1)), 1.2, { color: hex, roughness: 0.95 });
  const how: Record<FinishName, () => Finish> = {
    // floors
    oak: () => mk(wood(0xb98b5e, 8, 3), 1.3, { roughness: 0.42 }), marble: () => mk(tiles(0xe9e3d8, 2, 'rgba(150,140,125,0.55)', 5, true), 1.6, { roughness: 0.22 }),
    slate: () => mk(tiles(0x9aa1a3, 4, 'rgba(70,75,78,0.7)', 7), 1.2, { roughness: 0.5 }), deck: () => mk(wood(0x8d6b4d, 10, 13), 1.2, { roughness: 0.75 }),
    // walls
    white: () => paint(0xf4efe6), cream: () => paint(0xefe5d3), sage: () => paint(0xb9c4b0), blue: () => paint(0xa9bfce), clay: () => paint(0xd9bfa8), ceiling: () => paint(0xfbf9f5), wallTile: () => mk(tiles(0xdfe9ea, 4, 'rgba(255,255,255,0.95)', 11), 1.2, { roughness: 0.18 }), splash: () => mk(tiles(0xf1eee7, 8, 'rgba(180,170,155,0.7)', 15), 1.2, { roughness: 0.2 }),
    // joinery and furniture
    trim: () => plain(0xf7f4ee, 0.5), door: () => mk(wood(0x8a5a35, 3, 21), 1, { roughness: 0.5 }), walnut: () => mk(wood(0x6b4429, 4, 23), 0.9, { roughness: 0.45 }), birch: () => mk(wood(0xcfae84, 4, 25), 0.9, { roughness: 0.5 }),
    sofa: () => mk(weave(0x5f7480, 31), 0.35, { roughness: 0.95 }), cushion: () => mk(weave(0xc98f55, 32), 0.3, { roughness: 0.95 }), linen: () => mk(weave(0xf3efe8, 33), 0.4, { roughness: 0.95 }), duvet: () => mk(weave(0x7f95a3, 34), 0.45, { roughness: 0.95 }), curtain: () => mk(weave(0xe6dcc9, 35), 0.3, { roughness: 0.95, side: DoubleSide }),
    rug: () => mk(carpet(), 0, { roughness: 1 }), stone: () => mk(speckle(0x34373a, 0.3, 9000, 41), 0.7, { roughness: 0.22 }), cupboard: () => plain(0xe8e4db, 0.45), steel: () => plain(0xd3d7da, 0.34, 0.75, { envMapIntensity: 2.4 }), black: () => plain(0x15181b, 0.25), screen: () => plain(0x0b0e12, 0.08, 0.3), ceramic: () => plain(0xfbfbf9, 0.12), leaf: () => plain(0x4c7f45, 0.8), pot: () => plain(0xb9795a, 0.85), soil: () => plain(0x3d2c20, 1), mirror: () => plain(0xe9f0f3, 0.05, 0.55, { envMapIntensity: 2.5 }), shade: () => plain(0xfff3dc, 0.8, 0, { emissive: 0xffdca6, emissiveIntensity: 0.7 }), lamp: () => plain(0xffffff, 0.6, 0, { emissive: 0xfff2dc, emissiveIntensity: 1.6 }),
    books: () => plain(0x9c4a3c, 0.8), books2: () => plain(0x3f6475, 0.8), books3: () => plain(0xd2a94f, 0.8),
    glass: () => plain(0xcfe6f2, 0.05, 0.1, { transparent: true, opacity: 0.16, depthWrite: false }),
    rim: () => mk(rim(), 0, { transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), blob: () => mk(blob(), 0, { transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 }),
  };
  const made = new Map<FinishName, Finish>();
  /** A finish is drawn the first time it is asked for: a flat without a kitchen never draws kitchen tiles. */
  const f = (name: FinishName): Finish => { let x = made.get(name); if (!x) { x = how[name](); made.set(name, x); } return x; };
  const sky = view(); owned.push(sky);
  return { f, sky, dispose: () => { for (const o of owned) o.dispose(); } };
}
