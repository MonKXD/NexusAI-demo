import { BoxGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { TwinFacility } from './facilities';

export interface Shared { concrete: Material; dark: Material; glass: Material }
const Q = new Quaternion();
const std = (color: number, roughness = 0.85, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });

/** A simple 3D shape for one facility, standing at its place. Everything made here is listed in `own` so the scene can free it. */
export function buildFacility(f: TwinFacility, sh: Shared, own: (Material | { dispose(): void })[]): Group {
  const g = new Group();
  g.position.set(f.x, 0, f.z);
  g.userData.fid = f.id;
  const mat = (m: MeshStandardMaterial) => { own.push(m); return m; };
  const box = (w: number, h: number, d: number, m: Material, x: number, y: number, z: number, shadow = true) => {
    const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; g.add(b); own.push(b.geometry); return b;
  };
  const { w, d, h } = f;
  const wall = mat(std(0xf1ebdf, 0.85));
  const roofOf = (c: number) => mat(std(c, 0.7));
  switch (f.look) {
    case 'clubhouse': {
      box(w, h * 0.74, d, wall, 0, h * 0.37, 0);
      box(w * 0.92, h * 0.46, 0.08, sh.glass, 0, h * 0.36, d / 2 + 0.02);
      box(w * 0.64, h * 0.26, d * 0.7, wall, -w * 0.1, h * 0.74 + h * 0.13, 0);
      box(w + 0.7, 0.16, d + 0.7, roofOf(0x2f6a72), 0, h * 0.74 + 0.08, 0);
      break;
    }
    case 'pool': {
      box(w, 0.1, d, mat(std(0xe6dfd2, 0.95)), 0, 0.05, 0, false);
      const water = mat(new MeshStandardMaterial({ color: 0x59bfe6, roughness: 0.06, metalness: 0.1, emissive: 0x145a78, emissiveIntensity: 0.25 }));
      box(w - 0.9, 0.05, d - 0.9, water, 0, 0.1, 0, false);
      for (let i = 0; i < 4; i++) box(0.34, 0.1, 0.9, sh.concrete, -w / 2 + 0.9 + i * 0.7, 0.16, d / 2 - 0.45);
      break;
    }
    case 'gym': {
      box(w, h, d, wall, 0, h / 2, 0);
      box(w * 0.88, h * 0.52, 0.08, sh.glass, 0, h * 0.52, d / 2 + 0.02);
      box(w + 0.5, 0.16, d + 0.5, roofOf(0x45525e), 0, h + 0.08, 0);
      break;
    }
    case 'tennis': {
      box(w, 0.08, d, mat(std(0x4f8f6c, 0.9)), 0, 0.04, 0, false);
      const line = mat(std(0xf2f2ee, 0.9));
      const t = 0.06;
      for (const z of [-d / 2 + 0.3, d / 2 - 0.3]) box(w - 0.6, 0.02, t, line, 0, 0.09, z, false);
      for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) box(t, 0.02, d - 0.6, line, x, 0.09, 0, false);
      box(t, 0.02, d - 0.6, line, 0, 0.09, 0, false);
      box(0.04, 0.5, d - 0.5, mat(new MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })), 0, 0.33, 0, false);
      break;
    }
    case 'hall': {
      box(w, h * 0.72, d, wall, 0, h * 0.36, 0);
      box(w * 0.9, h * 0.4, 0.08, sh.glass, 0, h * 0.34, d / 2 + 0.02);
      const roof = new Mesh(new ConeGeometry(1, 1, 4), roofOf(0xb5654a));
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w * 0.78, h * 0.5, d * 0.78);
      roof.position.y = h * 0.72 + h * 0.25;
      roof.castShadow = true; g.add(roof); own.push(roof.geometry);
      break;
    }
    case 'lounge': {
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.14, h, 0.14, wall, (x * (w - 0.4)) / 2, h / 2, (z * (d - 0.4)) / 2);
      box(w + 0.4, 0.16, d + 0.4, roofOf(0x9a7a55), 0, h + 0.08, 0);
      box(w * 0.5, 0.3, 0.7, mat(std(0x7d8c9a)), 0, 0.2, 0);
      break;
    }
    case 'parking': {
      box(w, 0.05, d, mat(std(0x3b4047, 0.95)), 0, 0.025, 0, false);
      const bays = f.bays ?? [];
      const cols = Math.max(1, Math.ceil(bays.length / 2));
      const bw = Math.min(1.15, (w - 0.8) / cols);
      const lineMat = mat(std(0xf0f0ec, 0.9)), visitMat = mat(std(0x2aa9a0, 0.9));
      const carMat = mat(std(0xffffff, 0.45, 0.3)), cabinMat = mat(std(0x2c3440, 0.3, 0.2));
      const m = new Matrix4();
      const carBody = new InstancedMesh(new BoxGeometry(1, 1, 1), carMat, bays.length || 1);
      const carTop = new InstancedMesh(new BoxGeometry(1, 1, 1), cabinMat, bays.length || 1);
      own.push(carBody.geometry, carTop.geometry);
      const palette = [0xdfe3e8, 0x3a4a63, 0x8a2f2f, 0x2e2f33, 0xc9ccd1, 0x5a6f58].map((c) => new Color(c));
      let cars = 0;
      bays.forEach((b, i) => {
        const row = i % 2, col = Math.floor(i / 2);
        const x = -w / 2 + 0.4 + bw * (col + 0.5), z = (row === 0 ? -1 : 1) * (d / 4);
        box(0.05, 0.02, 2.2, b.visitor ? visitMat : lineMat, x - bw / 2, 0.06, z, false);
        if (i >= bays.length - 2) box(0.05, 0.02, 2.2, b.visitor ? visitMat : lineMat, x + bw / 2, 0.06, z, false);
        if (b.occupied) {
          m.compose(new Vector3(x, 0.32, z), Q, new Vector3(bw * 0.62, 0.42, 1.6)); carBody.setMatrixAt(cars, m);
          m.compose(new Vector3(x, 0.66, z), Q, new Vector3(bw * 0.5, 0.26, 0.85)); carTop.setMatrixAt(cars, m);
          carBody.setColorAt(cars, palette[i % palette.length]);
          cars++;
        }
      });
      carBody.count = cars; carTop.count = cars;
      carBody.castShadow = true; carTop.castShadow = true;
      g.add(carBody, carTop);
      break;
    }
    case 'gate': {
      box(w, 0.04, d, mat(std(0x3b4047, 0.95)), 0, 0.02, 0, false);
      box(0.4, 1.7, 0.4, sh.concrete, -w / 2 + 0.2, 0.85, 0);
      box(0.4, 1.7, 0.4, sh.concrete, w / 2 - 0.2, 0.85, 0);
      box(1.0, 1.5, 1.0, sh.concrete, -w / 2 - 0.9, 0.75, 0.2);
      box(1.1, 0.12, 1.1, sh.dark, -w / 2 - 0.9, 1.56, 0.2);
      const pivot = new Group();
      pivot.position.set(-w / 2 + 0.4, 1.35, 0);
      pivot.rotation.z = f.gate === 'open' ? 1.2 : 0; // raised when the board said open; shut (and grey) when closed or unknown
      const arm = new Mesh(new BoxGeometry(w - 0.8, 0.1, 0.1), mat(std(f.gate === 'unknown' || !f.gate ? 0x9aa3ad : 0xd9503c, 0.6)));
      arm.position.x = (w - 0.8) / 2; arm.castShadow = true; own.push(arm.geometry);
      pivot.add(arm); g.add(pivot);
      break;
    }
    case 'tank': {
      const legs = 4.2;
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.16, legs, 0.16, sh.dark, x * 0.95, legs / 2, z * 0.95);
      box(2.6, 0.12, 2.6, sh.dark, 0, legs, 0);
      const tank = new Mesh(new CylinderGeometry(1.3, 1.3, 2.1, 24), mat(std(0xdfe5ea, 0.5, 0.25)));
      tank.position.y = legs + 0.06 + 1.05; tank.castShadow = true; g.add(tank); own.push(tank.geometry);
      const dome = new Mesh(new ConeGeometry(1.4, 0.7, 24), sh.dark);
      dome.position.y = legs + 0.06 + 2.1 + 0.35; dome.castShadow = true; g.add(dome); own.push(dome.geometry);
      break;
    }
  }
  // an invisible box over the whole thing, so a tap on a thin shape still counts
  const hit = new Mesh(new BoxGeometry(Math.max(w, 1), Math.max(h, 0.6), Math.max(d, 1)), new MeshBasicMaterial({ visible: false }));
  hit.position.y = Math.max(h, 0.6) / 2; hit.userData.hit = true;
  g.add(hit); own.push(hit.geometry, hit.material as Material);
  return g;
}
