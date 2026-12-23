import {
  AmbientLight, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  SphereGeometry, Vector3, WebGLRenderer, type BufferGeometry,
} from 'three';
import { WALL_H, WALL_T, roomAt, roomSpot, stepTo, wallsOf, type FlatPlan, type PinView, type Wall } from './interior';

const EYE = 1.6;
const SPEED = 2.2;      // metres a second
const LOOK = 0.0055;    // radians a pixel when dragging
const TONE: Record<string, number> = { ok: 0x2f9e6b, warn: 0xdcae4e, bad: 0xe0482f, muted: 0x8a97a5 };
const ROOM_FLOOR = [0xe7dcc8, 0xdfd3be, 0xe3d8c4, 0xd9cdb8, 0xe5dac6, 0xdcd0bb];

/**
 * The inside of one flat, seen from a person's eye. Walls, floors and sensor pins are drawn from the plan; a person walks with
 * the keyboard or an on-screen stick and looks by dragging. Pins carry their label as a small HTML tag so it stays readable and
 * can be read out by screen readers through the room list (see InteriorView).
 */
export class InteriorScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(72, 1, 0.05, 60);
  private walls: Wall[];
  private pos = { x: 0, z: 0 };
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private raf = 0;
  private last = 0;
  private obs: ResizeObserver;
  private owned: { dispose(): void }[] = [];
  private pinMeshes = new Map<string, { mesh: Mesh; mat: MeshBasicMaterial; label: HTMLElement; alarm: boolean; at: Vector3 }>();
  private drag: { x: number; y: number } | null = null;
  private labels: HTMLElement;
  private onRoom: (id: string | null) => void;

  constructor(private host: HTMLElement, private plan: FlatPlan, private opts: { reduced: boolean; onRoom: (id: string | null) => void }) {
    this.onRoom = opts.onRoom;
    this.walls = wallsOf(plan);
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    host.appendChild(this.renderer.domElement);
    this.labels = document.createElement('div');
    this.labels.className = 'interior-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.appendChild(this.labels);

    this.scene.background = new Color(0xd9d2c4);
    this.scene.add(new HemisphereLight(0xffffff, 0xd8cab0, 1.7), new AmbientLight(0xffffff, 0.55));
    const sun = new DirectionalLight(0xfff1dc, 1.3); sun.position.set(plan.width * 0.3, 8, plan.depth * 0.2); this.scene.add(sun);
    this.build();

    const s = roomSpot(plan, 'living');
    this.pos = { x: s.x, z: s.z }; this.yaw = s.yaw;
    this.announce();
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.pdown); el.addEventListener('pointermove', this.pmove); el.addEventListener('pointerup', this.pup); el.addEventListener('pointercancel', this.pup);
    window.addEventListener('keydown', this.kdown); window.addEventListener('keyup', this.kup); window.addEventListener('blur', this.blur);
    this.obs = new ResizeObserver(() => this.resize());
    this.obs.observe(host);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private own<T extends { dispose(): void }>(x: T): T { this.owned.push(x); return x; }

  private build() {
    const p = this.plan, g = new Group();
    const wallMat = this.own(new MeshStandardMaterial({ color: 0xece4d4, roughness: 0.95 }));
    const outerMat = this.own(new MeshStandardMaterial({ color: 0xe2d8c4, roughness: 0.95 }));
    p.rooms.forEach((r, i) => {
      const geo = this.own(new PlaneGeometry(r.w, r.d)) as BufferGeometry;
      const mat = this.own(new MeshStandardMaterial({ color: ROOM_FLOOR[i % ROOM_FLOOR.length], roughness: 0.8 }));
      const m = new Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(r.x + r.w / 2, 0, r.z + r.d / 2); g.add(m);
    });
    const ceilMat = this.own(new MeshStandardMaterial({ color: 0xfdfaf4, roughness: 1 }));
    const ceil = new Mesh(this.own(new PlaneGeometry(p.width, p.depth)) as BufferGeometry, ceilMat); ceil.rotation.x = Math.PI / 2; ceil.position.set(p.width / 2, WALL_H, p.depth / 2); g.add(ceil);
    for (const w of this.walls) {
      const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), across = Math.abs(w.z2 - w.z1) < 1e-6;
      const m = new Mesh(this.own(new BoxGeometry(across ? len : WALL_T, WALL_H, across ? WALL_T : len)) as BufferGeometry, w.outer ? outerMat : wallMat);
      m.position.set((w.x1 + w.x2) / 2, WALL_H / 2, (w.z1 + w.z2) / 2); g.add(m);
    }
    const glass = this.own(new MeshStandardMaterial({ color: 0x9fd0ea, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.55 }));
    for (const w of p.windows) {
      const across = Math.abs(w.z2 - w.z1) < 1e-6, len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
      const m = new Mesh(this.own(new BoxGeometry(across ? len : WALL_T + 0.04, 1.1, across ? WALL_T + 0.04 : len)) as BufferGeometry, glass);
      m.position.set((w.x1 + w.x2) / 2, 1.5, (w.z1 + w.z2) / 2); g.add(m);
    }
    this.scene.add(g);
  }

  /** The pins and their labels. Called again whenever a reading changes. */
  setPins(pins: PinView[]) {
    const keep = new Set(pins.map((x) => x.kind));
    for (const [k, v] of this.pinMeshes) if (!keep.has(k as PinView['kind'])) { this.scene.remove(v.mesh); v.mesh.geometry.dispose(); v.mat.dispose(); v.label.remove(); this.pinMeshes.delete(k); }
    for (const pin of pins) {
      let e = this.pinMeshes.get(pin.kind);
      if (!e) {
        const mat = new MeshBasicMaterial({ color: TONE[pin.tone] });
        const mesh = new Mesh(new SphereGeometry(0.11, 20, 14), mat); mesh.position.set(pin.x, pin.y, pin.z); this.scene.add(mesh);
        const label = document.createElement('div'); this.labels.appendChild(label);
        e = { mesh, mat, label, alarm: false, at: new Vector3(pin.x, pin.y + 0.22, pin.z) }; this.pinMeshes.set(pin.kind, e);
      }
      e.mat.color.setHex(TONE[pin.tone]); e.alarm = pin.alarm;
      e.label.className = `interior-pin tone-${pin.tone}${pin.alarm && !this.opts.reduced ? ' pulse' : ''}${pin.alarm ? ' alarm' : ''}`;
      e.label.dataset.kind = pin.kind;
      e.label.innerHTML = '';
      const t = document.createElement('strong'); t.textContent = pin.title;
      const v = document.createElement('span'); v.textContent = pin.value;
      e.label.append(t, v);
    }
  }

  /** The on-screen stick: x is sideways, y is forward (both -1 to 1). */
  setMove(x: number, y: number) { this.stick = { x, y }; }
  /** Jump to a room (the front door for the living room). */
  goTo(roomId: string) { const s = roomSpot(this.plan, roomId); this.pos = { x: s.x, z: s.z }; this.yaw = s.yaw; this.pitch = s.pitch; this.announce(); }
  /** Where the person is now, for tests. */
  get where() { return { x: this.pos.x, z: this.pos.z, room: roomAt(this.plan, this.pos.x, this.pos.z)?.id ?? null }; }
  /** A test hook: press keys without a keyboard. */
  press(code: string, down: boolean) { if (down) this.keys.add(code); else this.keys.delete(code); }

  private lastRoom: string | null = null;
  private announce() { const id = roomAt(this.plan, this.pos.x, this.pos.z)?.id ?? null; if (id !== this.lastRoom) { this.lastRoom = id; this.onRoom(id); } }

  private kdown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement | null)?.closest?.('input,select,textarea')) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { this.keys.add(e.code); e.preventDefault(); }
  };
  private kup = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private blur = () => { this.keys.clear(); };
  private pdown = (e: PointerEvent) => { this.drag = { x: e.clientX, y: e.clientY }; try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* not supported */ } };
  private pmove = (e: PointerEvent) => {
    if (!this.drag) return;
    this.yaw -= (e.clientX - this.drag.x) * LOOK; this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch - (e.clientY - this.drag.y) * LOOK));
    this.drag = { x: e.clientX, y: e.clientY };
  };
  private pup = () => { this.drag = null; };

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  private frame = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const k = this.keys;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.y;
    let side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
    const len = Math.hypot(fwd, side); if (len > 1) { fwd /= len; side /= len; }
    if (fwd || side) {
      // yaw 0 faces +z (down the plan); "forward" is that way, "side" is to the right of it
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
      const to = { x: this.pos.x + (fx * fwd + rx * side) * SPEED * dt, z: this.pos.z + (fz * fwd + rz * side) * SPEED * dt };
      this.pos = stepTo(this.plan, this.walls, this.pos, to);
      this.announce();
    }
    this.camera.position.set(this.pos.x, EYE, this.pos.z);
    this.camera.rotation.order = 'YXZ'; this.camera.rotation.y = Math.PI + this.yaw; this.camera.rotation.x = this.pitch;
    const t = now / 1000;
    for (const e of this.pinMeshes.values()) e.mesh.scale.setScalar(e.alarm && !this.opts.reduced ? 1 + 0.35 * Math.sin(t * 7) : 1);
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
    this.raf = requestAnimationFrame(this.frame);
  };

  private placeLabels() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.camera.updateMatrixWorld();
    for (const e of this.pinMeshes.values()) {
      const v = e.at.clone().project(this.camera);
      const d = e.at.distanceTo(this.camera.position);
      const hide = v.z > 1 || v.z < -1 || d > 9 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1;
      e.label.style.display = hide ? 'none' : '';
      if (!hide) e.label.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.obs.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.pdown); el.removeEventListener('pointermove', this.pmove); el.removeEventListener('pointerup', this.pup); el.removeEventListener('pointercancel', this.pup);
    window.removeEventListener('keydown', this.kdown); window.removeEventListener('keyup', this.kup); window.removeEventListener('blur', this.blur);
    this.setPins([]);
    for (const o of this.owned) o.dispose();
    this.renderer.dispose(); el.remove(); this.labels.remove();
  }
}
