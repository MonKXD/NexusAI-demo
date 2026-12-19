import { BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, RingGeometry, SphereGeometry, Vector3 } from 'three';
import { drop, onLoop, pingPong, type Pt } from './motion';

// Cars, people, birds, clouds and fountain water for the 3D view. Decoration only: none of it is real data.
export interface LifeSpec { cx: number; span: number; front: number; x0: number; x1: number; zf: number; zb: number; fx: number; fz: number; rnd: () => number }
export interface Life { group: Group; owned: { dispose(): void }[]; tick(t: number, dt: number): void; setNight(on: boolean): void }

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const yaw = (h: number) => new Quaternion().setFromAxisAngle(UP, h);

export function buildLife(s: LifeSpec): Life {
  const group = new Group();
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T) => { owned.push(o); return o; };
  const m = new Matrix4();
  const mat = (color: number, roughness: number, metalness = 0) => own(new MeshStandardMaterial({ color, roughness, metalness }));

  // ---- cars: two lanes on the street, three on the inner ring road. Quiet colours only.
  const lanes = [s.front + 11.75 - 0.9, s.front + 11.75 + 0.9];
  const ring: Pt[] = [[s.x0 + 2, s.zb + 2.5], [s.x1 - 2, s.zb + 2.5], [s.x1 - 2, s.front + 3], [s.x0 + 2, s.front + 3]];
  type Car = { path: Pt[] | null; lane: number; dir: number; speed: number; start: number };
  const cars: Car[] = [];
  for (let i = 0; i < 9; i++) cars.push({ path: null, lane: i % 2, dir: i % 2 ? 1 : -1, speed: 2.4 + s.rnd() * 1.4, start: s.rnd() * s.span });
  for (let i = 0; i < 3; i++) cars.push({ path: ring, lane: 0, dir: 1, speed: 1.2 + s.rnd() * 0.4, start: i * 55 });
  const N = cars.length;
  const bodyGeo = own(new BoxGeometry(1, 1, 1));
  const body = new InstancedMesh(bodyGeo, mat(0xffffff, 0.35, 0.45), N);
  const cabin = new InstancedMesh(bodyGeo, mat(0x1f262e, 0.2, 0.3), N);
  const under = new InstancedMesh(bodyGeo, mat(0x15181c, 0.9), N);
  const headMat = own(new MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff0c0, emissiveIntensity: 0.1 }));
  const tailMat = own(new MeshStandardMaterial({ color: 0x8a1c1c, emissive: 0xd22b2b, emissiveIntensity: 0.1 }));
  const heads = new InstancedMesh(bodyGeo, headMat, N * 2);
  const tails = new InstancedMesh(bodyGeo, tailMat, N * 2);
  const paint = [0xe9eaec, 0x2a2d33, 0x7d8590, 0x3c4a5c, 0xb8bcc2, 0x4a5a50, 0x6b2f2f].map((c) => new Color(c));
  for (let i = 0; i < N; i++) body.setColorAt(i, paint[i % paint.length]);
  for (const o of [body, cabin, under, heads, tails]) { o.castShadow = o === body || o === cabin; group.add(o); }
  const put = (o: InstancedMesh, i: number, x: number, y: number, z: number, h: number, sx: number, sy: number, sz: number, ox = 0, oz = 0) => {
    const c = Math.cos(h), sn = Math.sin(h); // offset along the car, turned to its heading
    m.compose(new Vector3(x + ox * c + oz * sn, y, z - ox * sn + oz * c), yaw(h), new Vector3(sx, sy, sz)); o.setMatrixAt(i, m);
  };
  const placeCars = (t: number) => {
    cars.forEach((c, i) => {
      let x: number, z: number, h: number;
      if (c.path) { const p = onLoop(c.path, c.start + t * c.speed); x = p.x; z = p.z; h = p.heading; }
      else { const w = s.span; x = s.cx - w / 2 + ((((c.start + c.dir * t * c.speed) % w) + w) % w); z = lanes[c.lane]; h = c.dir > 0 ? 0 : Math.PI; }
      put(body, i, x, 0.42, z, h, 1.9, 0.42, 0.9);
      put(cabin, i, x, 0.76, z, h, 1.0, 0.28, 0.78, -0.12);
      put(under, i, x, 0.2, z, h, 1.7, 0.2, 0.84);
      put(heads, i * 2, x, 0.46, z, h, 0.06, 0.1, 0.18, 0.95, 0.3); put(heads, i * 2 + 1, x, 0.46, z, h, 0.06, 0.1, 0.18, 0.95, -0.3);
      put(tails, i * 2, x, 0.46, z, h, 0.05, 0.08, 0.2, -0.95, 0.3); put(tails, i * 2 + 1, x, 0.46, z, h, 0.05, 0.08, 0.2, -0.95, -0.3);
    });
    for (const o of [body, cabin, under, heads, tails]) o.instanceMatrix.needsUpdate = true;
  };

  // ---- people: slim figures in muted clothes, walking the courtyard paths and round the fountain
  const W = 26;
  const torsoGeo = own(new CylinderGeometry(0.075, 0.09, 0.34, 10)), headGeo = own(new SphereGeometry(0.065, 10, 8));
  const torso = new InstancedMesh(torsoGeo, mat(0xffffff, 0.8), W);
  const head = new InstancedMesh(headGeo, mat(0xc8a487, 0.8), W);
  const clothes = [0x2d3a4b, 0x55606b, 0xb9a98f, 0x6b7d64, 0x3b3b3f, 0xd8d4cb, 0x7a4b4b].map((c) => new Color(c));
  type Walker = { ax: number; az: number; bx: number; bz: number; speed: number; start: number; circle: boolean; r: number };
  const walkers: Walker[] = [];
  const pathZ = [s.front + 5.6, s.zb + 6.2, (s.front + s.zb) / 2];
  for (let i = 0; i < W; i++) {
    if (i < 8) walkers.push({ ax: 0, az: 0, bx: 0, bz: 0, speed: 0.5 + s.rnd() * 0.3, start: s.rnd() * 30, circle: true, r: 3.4 + s.rnd() * 0.8 });
    else { const z = pathZ[i % 3], a = s.x0 + 5 + s.rnd() * 20; walkers.push({ ax: a, az: z, bx: a + 14 + s.rnd() * 30, bz: z + (s.rnd() - 0.5) * 0.8, speed: 0.55 + s.rnd() * 0.45, start: s.rnd() * 60, circle: false, r: 0 }); }
    torso.setColorAt(i, clothes[i % clothes.length]);
  }
  torso.castShadow = true; group.add(torso, head);
  const placeWalkers = (t: number) => {
    walkers.forEach((w, i) => {
      let x: number, z: number, h: number;
      if (w.circle) { const a = (w.start + t * w.speed) / w.r; x = s.fx + Math.cos(a) * w.r; z = s.fz + Math.sin(a) * w.r; h = -a - Math.PI / 2; }
      else { const len = Math.hypot(w.bx - w.ax, w.bz - w.az), p = pingPong(len, w.start + t * w.speed); const k = p.k; x = w.ax + (w.bx - w.ax) * k; z = w.az + (w.bz - w.az) * k; h = Math.atan2(-(w.bz - w.az), w.bx - w.ax) + (p.back ? Math.PI : 0); }
      const bob = Math.abs(Math.sin((t * w.speed * 5) + i)) * 0.012; // a gentle step
      m.compose(new Vector3(x, 0.21 + bob, z), yaw(h), ONE); torso.setMatrixAt(i, m);
      m.compose(new Vector3(x, 0.44 + bob, z), yaw(h), ONE); head.setMatrixAt(i, m);
    });
    torso.instanceMatrix.needsUpdate = true; head.instanceMatrix.needsUpdate = true;
  };

  // ---- fountain: drops thrown outwards from the jet, and a slow ripple on the water
  const D = 70;
  const dropMat = own(new MeshStandardMaterial({ color: 0xdff3fb, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8 }));
  const drops = new InstancedMesh(own(new SphereGeometry(0.035, 6, 5)), dropMat, D);
  const spec = Array.from({ length: D }, (_, i) => ({ a: (i / D) * Math.PI * 2 * 3.7, phase: s.rnd(), reach: 0.5 + s.rnd() * 0.9, rise: 0.55 + s.rnd() * 0.55 }));
  const ripples = [0, 1].map(() => { const r = new Mesh(own(new RingGeometry(0.9, 1, 40)), own(new MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.2 }))); r.rotation.x = -Math.PI / 2; r.position.set(s.fx, 0.33, s.fz); return r; });
  group.add(drops, ...ripples);
  const placeDrops = (t: number) => {
    spec.forEach((d, i) => { const p = drop(t, d.phase, d.reach, d.rise); m.compose(new Vector3(s.fx + Math.cos(d.a) * p.r, 0.95 + p.y - 0.25, s.fz + Math.sin(d.a) * p.r), yaw(0), ONE); drops.setMatrixAt(i, m); });
    drops.instanceMatrix.needsUpdate = true;
    ripples.forEach((r, i) => { const k = ((t * 0.35 + i * 0.5) % 1); r.scale.setScalar(0.3 + k * 1.1); (r.material as MeshStandardMaterial).opacity = 0.4 * (1 - k); });
  };

  // ---- birds and clouds: day only, high and slow
  const sky = new Group();
  const wingGeo = own(new BoxGeometry(0.5, 0.02, 0.14)), birdMat = mat(0x3b4048, 0.9);
  const birds = Array.from({ length: 7 }, () => {
    const g = new Group(), a = new Mesh(wingGeo, birdMat), b = new Mesh(wingGeo, birdMat);
    a.position.x = -0.25; b.position.x = 0.25; g.add(a, b); sky.add(g);
    return { g, a, b, r: 40 + s.rnd() * 40, h: 22 + s.rnd() * 10, sp: 0.05 + s.rnd() * 0.04, ph: s.rnd() * 6.28, flap: 4 + s.rnd() * 2 };
  });
  const puffGeo = own(new SphereGeometry(1, 14, 10)), cloudMat = own(new MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.5, fog: false }));
  const clouds = Array.from({ length: 6 }, () => {
    const g = new Group();
    for (let k = 0; k < 4; k++) { const p = new Mesh(puffGeo, cloudMat); p.position.set((k - 1.5) * 9, (k % 2) * 1.5, (s.rnd() - 0.5) * 6); p.scale.set(9 + s.rnd() * 5, 3, 6); g.add(p); }
    g.position.set(s.cx + (s.rnd() - 0.5) * 500, 75 + s.rnd() * 25, -80 - s.rnd() * 160); sky.add(g);
    return { g, sp: 1.2 + s.rnd() * 1.2 };
  });
  group.add(sky);

  const tick = (t: number, dt = 0) => {
    placeCars(t); placeWalkers(t); placeDrops(t);
    for (const b of birds) {
      const a = b.ph + t * b.sp;
      b.g.position.set(s.cx + Math.cos(a) * b.r, b.h + Math.sin(t * 0.3 + b.ph), -20 + Math.sin(a) * b.r * 0.6);
      b.g.rotation.y = -a - Math.PI / 2;
      const f = Math.sin(t * b.flap) * 0.5; b.a.rotation.z = f; b.b.rotation.z = -f;
    }
    for (const c of clouds) { const w = 600; c.g.position.x = s.cx - w / 2 + ((((c.g.position.x - s.cx + w / 2) + dt * c.sp) % w) + w) % w; }
  };
  tick(0);
  return {
    group, owned, tick,
    setNight(on) {
      headMat.emissiveIntensity = on ? 2.4 : 0.1; tailMat.emissiveIntensity = on ? 1.4 : 0.1;
      sky.visible = !on;
    },
  };
}
