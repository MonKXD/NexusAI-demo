import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, PointLight, Scene, SphereGeometry, Vector3, WebGLRenderer, type BufferGeometry,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeFinishes, type FinishName } from './finishes';
import { boxOf, furnish, type Piece } from './furnish';
import { buildPiece } from './furnitureMeshes';
import { WALL_H, WALL_T, entrySpot, freeSpot, roomAt, roomSpot, stepTo, wallsOf, type FlatPlan, type PinView, type Room, type Solid, type Wall } from './interior';
import { movingRatio } from './sharpness';
import { DOOR_H, HEAD_H, lookOf, runsOf, sillOf, type RoomLook, type Run } from './interiorGeom';

const EYE = 1.6;
const SPEED = 2.2;      // metres a second
const LOOK = 0.0055;    // radians a pixel when dragging
const TONE: Record<string, number> = { ok: 0x2f9e6b, warn: 0xdcae4e, bad: 0xe0482f, muted: 0x8a97a5 };
const FLOOR: Record<RoomLook, FinishName> = { living: 'marble', bedroom: 'oak', kitchen: 'marble', bathroom: 'slate', balcony: 'deck', other: 'marble' };
const PAINT: Record<RoomLook, FinishName> = { living: 'cream', bedroom: 'blue', kitchen: 'white', bathroom: 'white', balcony: 'clay', other: 'white' };
const RAIL_H = 1.05;
const SKIRT_H = 0.09;

/**
 * The inside of one flat, seen from a person's eye. Walls, openings, floors and sensor pins are drawn from the plan; paint, tiles,
 * light and furniture are an illustration (furnish.ts), which the screen says. Drawn only when something changes. A person walks with
 * the keyboard or an on-screen stick and looks by dragging. Pins carry their label as a small HTML tag so it stays readable and
 * can be read out by screen readers through the room list (see InteriorView).
 */
export class InteriorScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(72, 1, 0.05, 60);
  private walls: Wall[];
  private runs: Run[];
  private pieces: Piece[];
  private solids: Solid[];
  private lamp = new PointLight(0xffe2b8, 5, 9, 1.6);
  private dirty = true;
  private full = 1;        // pixels per point when standing still
  private moving = 1;      // the same while moving: lowered on a device that cannot keep up
  private gaps: number[] = []; // what the last few drawn frames cost, in milliseconds
  private drew = false;    // the previous frame was drawn
  private stillFrom = 0;   // when the person stopped, or 0 while moving
  private size = '';
  private pos = { x: 0, z: 0 };
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private raf = 0;
  private last = 0;
  private obs: ResizeObserver;
  private owned: { dispose(): void }[] = [];
  private pinMeshes = new Map<string, { mesh: Mesh; mat: MeshBasicMaterial; label: HTMLElement; alarm: boolean; at: Vector3; room: string; look: string; text: string }>();
  private drag: { x: number; y: number } | null = null;
  private labels: HTMLElement;
  private onRoom: (id: string | null) => void;

  constructor(private host: HTMLElement, private plan: FlatPlan, private opts: { reduced: boolean; /** no shadows or reflections, for slow devices */ light?: boolean; onRoom: (id: string | null) => void }) {
    this.onRoom = opts.onRoom;
    this.walls = wallsOf(plan);
    this.runs = runsOf(plan);
    this.pieces = furnish(plan);
    this.solids = this.pieces.filter((q) => q.solid).map(boxOf);
    this.renderer = new WebGLRenderer({ antialias: true });
    this.full = this.moving = opts.light ? 1 : Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.full);
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    host.appendChild(this.renderer.domElement);
    this.labels = document.createElement('div');
    this.labels.className = 'interior-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.appendChild(this.labels);

    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    if (!opts.light) {
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = false; // nothing in the flat moves
      const pm = new PMREMGenerator(this.renderer), room = new RoomEnvironment();
      this.scene.environment = this.own(pm.fromScene(room, 0.04).texture); this.scene.environmentIntensity = 0.45;
      room.dispose(); pm.dispose();
    }
    this.scene.background = new Color(0x3c5a34); // treetops, straight down from a balcony
    this.scene.add(new HemisphereLight(0xfdfaf4, 0xcdb99c, opts.light ? 2.6 : 1.55), this.lamp);
    this.build();

    const s = freeSpot(plan, this.walls, this.solids, entrySpot(plan));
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

  /** What was drawn, for tests. */
  get drawn() { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, pieces: this.pieces.length, ratio: this.renderer.getPixelRatio(), frame: this.renderer.info.render.frame }; }

  private own<T extends { dispose(): void }>(x: T): T { this.owned.push(x); return x; }

  private build() {
    const p = this.plan, { f, sky, dispose } = makeFinishes();
    this.own({ dispose });
    const lots = new Map<FinishName, BufferGeometry[]>();
    const add = (name: FinishName, geo: BufferGeometry) => { const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose(); const l = lots.get(name); if (l) l.push(g); else lots.set(name, [g]); };
    /** A box whose pattern keeps its real size: planks and tiles never stretch. */
    const box = (name: FinishName, w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) => {
      const g = new BoxGeometry(w, h, d), m = f(name).metres, uv = g.getAttribute('uv');
      if (m > 0) for (let i = 0; i < uv.count; i++) { const face = i >> 2; uv.setXY(i, (uv.getX(i) * (face < 2 ? d : w)) / m, (uv.getY(i) * (face === 2 || face === 3 ? d : h)) / m); }
      if (turn) g.rotateY(turn);
      g.translate(x, y, z); add(name, g);
    };
    /** A box along a stretch of wall: from a to b, `off` metres to the side of its middle line. */
    const along = (run: Run, name: FinishName, a: number, b: number, y1: number, y2: number, thick: number, off = 0) => { if (b - a < 1e-3 || y2 - y1 < 1e-3) return; const c = (a + b) / 2; if (run.across) box(name, b - a, y2 - y1, thick, c, (y1 + y2) / 2, run.at + off); else box(name, thick, y2 - y1, b - a, run.at + off, (y1 + y2) / 2, c); };
    const flat = (name: FinishName, r: { x: number; z: number; w: number; d: number }, y: number, up: boolean) => {
      const g = new PlaneGeometry(r.w, r.d), m = f(name).metres, uv = g.getAttribute('uv');
      if (m > 0) for (let i = 0; i < uv.count; i++) uv.setXY(i, (r.x + uv.getX(i) * r.w) / m, (r.z + uv.getY(i) * r.d) / m);
      g.rotateX(up ? -Math.PI / 2 : Math.PI / 2); g.translate(r.x + r.w / 2, y, r.z + r.d / 2); add(name, g);
    };

    for (const r of p.rooms) {
      flat(FLOOR[lookOf(r)], r, 0, true); flat('ceiling', r, WALL_H, false);
      if (lookOf(r) !== 'balcony') { flat('rim', r, 0.004, true); flat('rim', r, WALL_H - 0.004, false); }
      box('ceiling', r.w + WALL_T, 0.1, r.d + WALL_T, r.x + r.w / 2, WALL_H + 0.06, r.z + r.d / 2); // keeps the sun out
      const big = r.w * r.d > 14, n = big ? 2 : 1; // ceiling lights, along the longer side
      for (let i = 0; i < n; i++) { const k = n === 1 ? 0.5 : 0.27 + i * 0.46, x = r.w >= r.d ? r.x + r.w * k : r.x + r.w / 2, z = r.w >= r.d ? r.z + r.d / 2 : r.z + r.d * k; for (const [name, rad, y] of [['trim', 0.17, WALL_H - 0.015], ['lamp', 0.145, WALL_H - 0.026]] as const) { const g = new CylinderGeometry(rad, rad, 0.02, 32); g.translate(x, y, z); add(name, g); } }
    }

    const runs = this.runs, T = WALL_T;
    for (const run of runs) {
      const touches = (v: number) => runs.some((o) => o !== run && o.across === run.across && Math.abs(o.at - run.at) < 1e-6 && (Math.abs(o.a - v) < 1e-6 || Math.abs(o.b - v) < 1e-6));
      const a = run.a - (touches(run.a) ? 0 : T / 2), b = run.b + (touches(run.b) ? 0 : T / 2); // corners are filled
      const sides = [[run.minus, -1], [run.plus, 1]] as const;
      const sill = sillOf(run), top = run.kind === 'window' ? HEAD_H : DOOR_H;
      const solid: [number, number][] = run.kind === 'wall' ? [[0, run.rail ? RAIL_H * 0.32 : WALL_H]] : run.kind === 'window' && !run.rail ? [[0, sill], [top, WALL_H]] : run.rail ? (run.kind === 'window' ? [[0, RAIL_H * 0.32]] : []) : [[top, WALL_H]];
      for (const [y1, y2] of solid) {
        along(run, 'white', a, b, y1, y2, T);
        // each room paints its own side; a bathroom is tiled to above the door
        for (const [r, s] of sides) {
          const look = r ? lookOf(r) : null, off = s * (T / 2 + 0.004);
          if (look === 'bathroom') { along(run, 'wallTile', a, b, y1, Math.min(y2, DOOR_H), 0.008, off); along(run, 'white', a, b, Math.max(y1, DOOR_H), y2, 0.008, off); }
          else along(run, look ? PAINT[look] : 'cream', a, b, y1, y2, 0.008, off);
          if (r && look !== 'bathroom' && y1 === 0 && !run.rail) along(run, 'trim', a, b, 0, SKIRT_H, 0.024, s * (T / 2 + 0.012));
        }
      }
      if (run.rail && run.kind !== 'door') {
        along(run, 'steel', a, b, RAIL_H - 0.03, RAIL_H + 0.01, 0.05);
        for (let v = a + 0.05, n = Math.max(1, Math.round((b - a) / 0.12)), k = 0; k <= n; k++) along(run, 'steel', v + ((b - a - 0.1) * k) / n - 0.007, v + ((b - a - 0.1) * k) / n + 0.007, RAIL_H * 0.32, RAIL_H, 0.014);
      } else if (run.kind === 'window') this.window(run, sill, along);
      else if (run.kind !== 'wall') this.door(run, along, box);
    }

    for (const q of this.pieces) {
      buildPiece(q, add);
      if (q.kind === 'rug') continue;
      const g = new PlaneGeometry(q.w * 1.3, q.d * 1.3); g.rotateX(-Math.PI / 2); g.rotateY((q.turn * Math.PI) / 2); g.translate(q.x, 0.02, q.z); add('blob', g);
    }

    const flatGroup = new Group(), bare = new Set<FinishName>(['rim', 'blob', 'glass']);
    for (const [name, list] of lots) {
      const g = mergeGeometries(list); for (const x of list) x.dispose();
      if (!g) continue;
      const m = new Mesh(this.own(g), f(name).mat); m.castShadow = !bare.has(name) && name !== 'lamp' && name !== 'shade'; m.receiveShadow = !bare.has(name);
      flatGroup.add(m);
    }
    this.scene.add(flatGroup);

    // outside the windows
    const far = Math.max(p.width, p.depth) + 26;
    const dome = new Mesh(this.own(new CylinderGeometry(far, far, far * 2, 48, 1, true)), this.own(new MeshBasicMaterial({ map: sky, side: BackSide, toneMapped: false })));
    sky.repeat.set(3, 1); dome.position.set(p.width / 2, EYE + far * 0.2, p.depth / 2); this.scene.add(dome);
    this.sun(runs);
  }

  /** Frame, middle bar, sill, glass and curtains. */
  private window(run: Run, sill: number, along: (run: Run, name: FinishName, a: number, b: number, y1: number, y2: number, thick: number, off?: number) => void) {
    const { a, b } = run, w = 0.05, n = Math.max(1, Math.round((b - a) / 0.85));
    along(run, 'trim', a, b, sill, sill + w, WALL_T + 0.02); along(run, 'trim', a, b, HEAD_H - w, HEAD_H, WALL_T + 0.02);
    for (let i = 0; i <= n; i++) { const c = a + w / 2 + ((b - a - w) * i) / n; along(run, 'trim', c - w / 2, c + w / 2, sill, HEAD_H, i === 0 || i === n ? WALL_T + 0.02 : 0.06); }
    along(run, 'glass', a, b, sill, HEAD_H, 0.012);
    for (const [r, s] of [[run.minus, -1], [run.plus, 1]] as const) {
      if (!r) continue;
      along(run, 'trim', a - 0.04, b + 0.04, sill - 0.03, sill, 0.1, s * (WALL_T / 2 + 0.04));
      const look = lookOf(r);
      if (look !== 'living' && look !== 'bedroom') continue;
      const [lo, hi] = run.across ? [r.x, r.x + r.w] : [r.z, r.z + r.d], c1 = Math.max(lo + 0.1, a - 0.28), c2 = Math.min(hi - 0.1, b + 0.28), pull = Math.min(0.42, (b - a) * 0.22);
      along(run, 'walnut', c1 - 0.05, c2 + 0.05, HEAD_H + 0.13, HEAD_H + 0.155, 0.025, s * (WALL_T / 2 + 0.11));
      for (const [q1, q2] of [[c1, a + pull], [b - pull, c2]]) for (let v = q1, k = 0; v < q2 - 0.01; v += 0.055, k++) along(run, 'curtain', v, Math.min(q2, v + 0.057), sill < 1 ? 0.12 : sill - 0.15, HEAD_H + 0.14, 0.04, s * (WALL_T / 2 + 0.11 + (k % 2 ? 0.018 : -0.018)));
    }
  }

  /** A frame round a doorway; a room door stands open against the wall, the front door is shut. Wide gaps stay open arches. */
  private door(run: Run, along: (run: Run, name: FinishName, a: number, b: number, y1: number, y2: number, thick: number, off?: number) => void, box: (name: FinishName, w: number, h: number, d: number, x: number, y: number, z: number, turn?: number) => void) {
    const { a, b } = run, w = 0.055, deep = WALL_T + 0.05;
    along(run, 'trim', a - 0.02, a + w, 0, DOOR_H + 0.03, deep); along(run, 'trim', b - w, b + 0.02, 0, DOOR_H + 0.03, deep); along(run, 'trim', a - 0.02, b + 0.02, DOOR_H - 0.02, DOOR_H + 0.03, deep);
    if (run.kind === 'entry') {
      along(run, 'door', a + w, b - w, 0.01, DOOR_H - 0.02, 0.05);
      const s = run.plus ? 1 : -1;
      for (const y of [0.55, 1.45]) along(run, 'walnut', a + w + 0.12, b - w - 0.12, y - 0.32, y + 0.32, 0.012, s * 0.03);
      along(run, 'steel', b - w - 0.1, b - w - 0.07, 0.95, 1.15, 0.05, s * 0.05);
      return;
    }
    if (!run.plus || !run.minus) return;
    if (lookOf(run.plus) === 'balcony' || lookOf(run.minus) === 'balcony') { // a glass sliding door, half open
      const c = (a + b) / 2;
      along(run, 'glass', a + w, c, 0.05, DOOR_H - 0.05, 0.012);
      for (const [q1, q2, y1, y2] of [[a + w, c, 0, 0.06], [a + w, c, DOOR_H - 0.08, DOOR_H - 0.02], [a + w, a + w + 0.05, 0, DOOR_H - 0.02], [c - 0.05, c, 0, DOOR_H - 0.02]]) along(run, 'trim', q1, q2, y1, y2, 0.04);
      return;
    }
    if (b - a > 1.3) return;
    const into = lookOf(run.plus) === 'living' || lookOf(run.plus) === 'balcony' ? -1 : 1; // doors open into the smaller room
    const len = b - a - w * 2, mid = into * (len / 2 + deep / 2), h = DOOR_H - 0.03;
    if (run.across) { box('door', 0.04, h, len, a + w + 0.02, h / 2 + 0.01, run.at + mid); box('steel', 0.1, 0.02, 0.09, a + w + 0.03, 1, run.at + into * (len + deep / 2 - 0.09)); }
    else { box('door', len, h, 0.04, run.at + mid, h / 2 + 0.01, a + w + 0.02); box('steel', 0.09, 0.02, 0.1, run.at + into * (len + deep / 2 - 0.09), 1, a + w + 0.03); }
  }

  /** Sunlight through the side of the flat with the most window, falling on the floor. */
  private sun(runs: Run[]) {
    const p = this.plan, sum = new Map<string, number>();
    for (const r of runs) if (r.kind === 'window' && !(r.minus && r.plus)) { const k = `${r.across ? 0 : r.plus ? -1 : 1},${r.across ? (r.plus ? -1 : 1) : 0}`; sum.set(k, (sum.get(k) ?? 0) + r.b - r.a); }
    const [dx, dz] = ([...sum].sort((q, r) => r[1] - q[1])[0]?.[0] ?? '0,1').split(',').map(Number);
    const sun = new DirectionalLight(0xffe6c0, this.opts.light ? 0.8 : 4.6), reach = Math.hypot(p.width, p.depth) / 2 + 1;
    const c = { x: p.width / 2, z: p.depth / 2 }, side = 0.45;
    sun.position.set(c.x + (dx + (dx ? 0 : side)) * 14, 12, c.z + (dz + (dz ? 0 : side)) * 14); sun.target.position.set(c.x, 0, c.z);
    if (!this.opts.light) {
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 50 }); sun.shadow.camera.updateProjectionMatrix();
      this.own(sun);
    }
    this.scene.add(sun, sun.target);
    this.renderer.shadowMap.needsUpdate = true; // drawn once, with everything in place
  }

  /** The pins and their labels. Called again whenever a reading changes. */
  setPins(pins: PinView[]) {
    const keep = new Set(pins.map((x) => x.kind));
    for (const [k, v] of this.pinMeshes) if (!keep.has(k as PinView['kind'])) { this.scene.remove(v.mesh); v.mesh.geometry.dispose(); v.mat.dispose(); v.label.remove(); this.pinMeshes.delete(k); this.dirty = true; }
    for (const pin of pins) {
      let e = this.pinMeshes.get(pin.kind);
      if (!e) {
        // a small white sensor on the wall (the fire sensor on the ceiling) with a light in the colour of its state
        const at = this.mount(pin), mat = new MeshBasicMaterial({ color: TONE[pin.tone], toneMapped: false });
        const mesh = new Mesh(new SphereGeometry(0.03, 20, 14), mat); mesh.position.copy(at); this.scene.add(mesh);
        const g = pin.kind === 'fire' ? new CylinderGeometry(0.075, 0.06, 0.05, 28) : new BoxGeometry(0.13, 0.17, 0.13), body = new Mesh(this.own(g), this.own(new MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.4 })));
        body.position.copy(at); if (pin.kind === 'fire') body.position.y += 0.03; else body.scale.setScalar(0.75); this.scene.add(body);
        const label = document.createElement('div'); this.labels.appendChild(label);
        e = { mesh, mat, label, alarm: false, at: at.clone().add(new Vector3(0, pin.kind === 'fire' ? -0.1 : 0.16, 0)), room: pin.room, look: '', text: '' }; this.pinMeshes.set(pin.kind, e);
      }
      // the room is drawn again only if this changes what is seen in it; a new number changes the label alone
      const now = `${pin.tone}|${pin.alarm}`, text = `${now}|${pin.title}|${pin.value}`;
      if (e.look !== now) { e.look = now; this.dirty = true; e.mat.color.setHex(TONE[pin.tone]); e.alarm = pin.alarm; e.mesh.scale.setScalar(pin.alarm ? 2.4 : 1); }
      if (e.text === text) continue;
      e.text = text;
      e.label.className = `interior-pin tone-${pin.tone}${pin.alarm && !this.opts.reduced ? ' pulse' : ''}${pin.alarm ? ' alarm' : ''}`;
      e.label.dataset.kind = pin.kind;
      e.label.innerHTML = '';
      const t = document.createElement('strong'); t.textContent = pin.title;
      const v = document.createElement('span'); v.textContent = pin.value;
      e.label.append(t, v);
    }
  }

  /** Where a sensor is fixed: the ceiling above its spot, or the nearest wall of its room. */
  private mount(pin: PinView): Vector3 {
    if (pin.kind === 'fire') return new Vector3(pin.x, WALL_H - 0.075, pin.z);
    let best = new Vector3(pin.x, pin.y, pin.z), bd = Infinity;
    for (const r of this.runs) {
      const s = r.plus?.id === pin.room ? 1 : r.minus?.id === pin.room ? -1 : 0;
      if (!s || r.kind !== 'wall' || r.rail || r.b - r.a < 0.3) continue;
      const v = Math.min(r.b - 0.15, Math.max(r.a + 0.15, r.across ? pin.x : pin.z)), at = r.at + s * (WALL_T / 2 + 0.03), q = r.across ? new Vector3(v, pin.y, at) : new Vector3(at, pin.y, v), d = Math.hypot(q.x - pin.x, q.z - pin.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  /** The on-screen stick: x is sideways, y is forward (both -1 to 1). */
  setMove(x: number, y: number) { this.stick = { x, y }; }
  /** Jump to a room (the front door for the living room). */
  goTo(roomId: string) { const s = freeSpot(this.plan, this.walls, this.solids, roomSpot(this.plan, roomId)); this.dirty = true; this.pos = { x: s.x, z: s.z }; this.yaw = s.yaw; this.pitch = s.pitch; this.announce(); }
  /** Where the person is now, for tests. */
  get where() { return { x: this.pos.x, z: this.pos.z, room: roomAt(this.plan, this.pos.x, this.pos.z)?.id ?? null }; }
  /** A test hook: press keys without a keyboard. */
  press(code: string, down: boolean) { if (down) this.keys.add(code); else this.keys.delete(code); }

  private lastRoom: string | null = null;
  private announce() {
    const r: Room | null = roomAt(this.plan, this.pos.x, this.pos.z), id = r?.id ?? null;
    if (r) this.lamp.position.set(r.x + r.w / 2, WALL_H - 0.35, r.z + r.d / 2); // the light of the room you are in
    if (id !== this.lastRoom) { this.lastRoom = id; this.onRoom(id); }
  }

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
    this.drag = { x: e.clientX, y: e.clientY }; this.dirty = true;
  };
  private pup = () => { this.drag = null; };

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, size = `${w}x${h}`;
    if (size === this.size) return;
    this.size = size;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.fov = w < h ? 78 : 66; this.camera.updateProjectionMatrix();
    this.draw(); // a resized canvas is blank until it is drawn again
  }

  private frame = (now: number) => {
    const gap = now - this.last, dt = Math.min(0.1, gap / 1000); this.last = now;
    const k = this.keys;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.y;
    let side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
    const len = Math.hypot(fwd, side); if (len > 1) { fwd /= len; side /= len; }
    if (fwd || side) {
      // yaw 0 faces +z (down the plan); "forward" is that way, "side" is to the right of it
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
      const to = { x: this.pos.x + (fx * fwd + rx * side) * SPEED * dt, z: this.pos.z + (fz * fwd + rz * side) * SPEED * dt };
      this.pos = stepTo(this.plan, this.walls, this.pos, to, this.solids); this.dirty = true;
      this.announce();
    }
    this.raf = requestAnimationFrame(this.frame);
    if (this.drew) this.gaps.push(gap); // the time after a drawn frame is what that frame cost
    this.drew = false;
    if (!this.dirty) { // standing still costs nothing (an alarm pulses in its label, not here)
      this.stillFrom ||= now;
      if (now - this.stillFrom > 180) { // really still, not a frame missed between two finger moves
        this.gaps = [];
        if (this.renderer.getPixelRatio() !== this.full) this.sharpness(this.full);
      }
      return;
    }
    this.stillFrom = 0; this.drew = true;
    if (this.gaps.length >= 4) { this.moving = movingRatio(this.moving, this.gaps); this.gaps = []; if (this.renderer.getPixelRatio() !== this.moving) { this.sharpness(this.moving); return; } }
    this.draw();
  };

  /** Changes how many pixels are drawn, and draws at once: a resized canvas is blank until then. */
  private sharpness(ratio: number) { this.renderer.setPixelRatio(ratio); this.draw(); }

  private draw() {
    this.dirty = false;
    this.camera.position.set(this.pos.x, EYE, this.pos.z);
    this.camera.rotation.order = 'YXZ'; this.camera.rotation.y = Math.PI + this.yaw; this.camera.rotation.x = this.pitch;
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  private placeLabels() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.camera.updateMatrixWorld();
    for (const e of this.pinMeshes.values()) {
      const v = e.at.clone().project(this.camera);
      const d = e.at.distanceTo(this.camera.position);
      // a wall hides a sensor's label, except in an alarm
      const hide = (!e.alarm && e.room !== this.lastRoom && this.lastRoom !== null) || v.z > 1 || v.z < -1 || d > 9 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1;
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
