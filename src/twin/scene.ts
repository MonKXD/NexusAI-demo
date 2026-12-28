import {
  ACESFilmicToneMapping, AmbientLight, BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, EdgesGeometry, Fog, Group, HemisphereLight,
  IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, PCFSoftShadowMap, PerspectiveCamera,
  MeshBasicMaterial, PlaneGeometry, PMREMGenerator, RingGeometry, Quaternion, Raycaster, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildLife, type Life } from './life';
import { motionAllowed } from './motion';
import { VIDEO_TYPES, samplePath, type CamPath, type View } from './photo';
import { buildFacility } from './facilityMeshes';
import { isFacilityId, type TwinFacility } from './facilities';
import { CELL_H, CELL_W, MINE_COLOUR, NEUTRAL_COLOUR, TOWER_DEPTH, seenFrom, type TwinFlat, type TwinLayout, type TwinTower } from './layout';

export interface SceneEvents {
  /** Pixels at the left and right that panels cover, so the towers are framed in the open middle. */
  insets?: () => { left: number; right: number };
  /** Slide the camera in when the society first appears. Off for tests and for people who prefer less motion. */
  intro?: boolean;
  /** Cars, people, birds and water move. Off in tests unless asked for, in Light mode, and when the device asks for less motion. */
  motion?: boolean;
  onHover: (id: string | null, x: number, y: number) => void;
  onSelect: (id: string | null) => void;
}

const IDENTITY = new Quaternion();
const MARK_MINE = 0x0e7c86;
const MARK_SEL = 0x14202b;

interface Look { top: number; horizon: number; ground: number; plaza: number; lawn: number; court: number; road: number; hemi: number; sun: number; env: number; glow: number; lamp: number; exposure: number; filler: number; concrete: number; trim: number }
const DAY: Look = { top: 0x7ea8d6, horizon: 0xf6efe4, ground: 0xc9c6bd, plaza: 0xd6d1c6, lawn: 0x9bb28a, court: 0x6fa35e, road: 0x40454c, hemi: 0.55, sun: 2.5, env: 0.55, glow: 0, lamp: 0, exposure: 0.95, filler: 0xe9ecef, concrete: 0xe2e5e8, trim: 0xc9ced3 };
const NIGHT: Look = { top: 0x050b19, horizon: 0x1c2c4a, ground: 0x1f2630, plaza: 0x2a313b, lawn: 0x1d2e25, court: 0x1f3a2a, road: 0x14171c, hemi: 0.25, sun: 0.35, env: 0.28, glow: 0.06, lamp: 1.6, exposure: 0.95, filler: 0x3f4a5c, concrete: 0x8a93a0, trim: 0x6d7683 };

/** Same numbers every time, so the surroundings never jump around. */
function seeded(seed: number) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

/** Halfway colour between two hex colours. */
function mid(a: number, b: number): number { const c = new Color(a).lerp(new Color(b), 0.55); return c.getHex(); }

function skyTexture(top: number, horizon: number): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, `#${top.toString(16).padStart(6, '0')}`);
    grad.addColorStop(0.45, `#${mid(top, horizon).toString(16).padStart(6, '0')}`);
    grad.addColorStop(0.75, `#${horizon.toString(16).padStart(6, '0')}`);
    grad.addColorStop(1, `#${horizon.toString(16).padStart(6, '0')}`);
    g.fillStyle = grad; g.fillRect(0, 0, 8, 256);
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

/** One floor of side windows, repeated up the walls of a tower. */
function facadeTexture(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#e4e7ea'; g.fillRect(0, 0, 128, 128);
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#a9bfd2'); grad.addColorStop(1, '#6f8aa4');
    g.fillStyle = grad; g.fillRect(14, 22, 100, 78);
    g.strokeStyle = '#cfd5da'; g.lineWidth = 3; g.strokeRect(14, 22, 100, 78);
    g.beginPath(); g.moveTo(64, 22); g.lineTo(64, 100); g.stroke();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4; return t;
}

/** The three.js side of the 3D view: towers drawn as plain concrete-and-glass buildings from the flats the admin entered. Renders only when something changes. */
export class TwinScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(40, 1, 0.1, 700);
  private controls: OrbitControls;
  private ray = new Raycaster();
  private slabs: InstancedMesh | null = null;
  private flats: TwinFlat[] = [];
  private towers: TwinTower[] = [];
  private index = new Map<string, number>();
  private markMine = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: MARK_MINE }));
  private markSel = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: MARK_SEL }));
  private down: { x: number; y: number } | null = null;
  private raf = 0;
  private obs: ResizeObserver;
  private center = new Vector3();
  private labels: { el: HTMLElement; at: Vector3 }[] = [];
  private world = new Group(); // everything that is rebuilt with the layout
  private night = false;
  private introDone = false;
  private envTex: Texture;
  private sky: Texture;
  private groundMat = new MeshStandardMaterial({ color: DAY.ground, roughness: 1 });
  private plazaMat = new MeshStandardMaterial({ color: DAY.plaza, roughness: 0.95 });
  private gardenMat = new MeshStandardMaterial({ color: 0x4f9a5a, roughness: 0.9 });
  private courtMat = new MeshStandardMaterial({ color: DAY.court, roughness: 1 });
  private lawnMat = new MeshStandardMaterial({ color: DAY.lawn, roughness: 1 });
  private roadMat = new MeshStandardMaterial({ color: DAY.road, roughness: 0.9 });
  private concrete = new MeshStandardMaterial({ color: 0xeceeef, roughness: 0.85 });
  private plaster = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  private frame = new MeshStandardMaterial({ color: 0x4a5057, roughness: 0.5, metalness: 0.3 });
  private railGlass = new MeshStandardMaterial({ color: 0xcfe3ee, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.38, depthWrite: false });
  private dark = new MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.8 });
  private glass = new MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.22, envMapIntensity: 1.4, emissive: 0xffffff, emissiveIntensity: 0 });
  private fillerMat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  private lampMat = new MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffd98a, emissiveIntensity: 0 });
  private hemi = new HemisphereLight(0xffffff, 0xb8b4a8, DAY.hemi);
  private sun = new DirectionalLight(0xffe8c8, DAY.sun);
  private facade = facadeTexture();
  private owned: (Material | Texture)[] = [];
  private facs: TwinFacility[] = [];
  private facGroup = new Group();
  private facOwned: { dispose(): void }[] = [];
  private light = false;
  private life: Life | null = null;
  private clock = 0;
  private moving = false;
  private lastFrame = 0;
  private anim = 0;
  private reduced = false;
  private colourMap: Map<string, number> | null = null;
  private cw = 0; // width of the towers' layout, for the compound wall
  private facLabels: { el: HTMLElement; at: Vector3 }[] = [];
  private rest: { pos: Vector3; target: Vector3 } | null = null;
  private pulse: { mesh: Mesh; base: number; raf: number } | null = null;

  constructor(private host: HTMLElement, private ev: SceneEvents) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.touchAction = 'none';
    host.appendChild(this.renderer.domElement);

    const pm = new PMREMGenerator(this.renderer);
    this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = DAY.env;

    this.sky = skyTexture(DAY.top, DAY.horizon);
    this.scene.background = this.sky;
    this.scene.fog = new Fog(DAY.horizon, 90, 300);
    this.scene.add(this.hemi, new AmbientLight(0xffffff, 0.15), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;

    const ground = new Mesh(new PlaneGeometry(900, 900), this.groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true;
    this.scene.add(ground, this.world, this.facGroup);
    this.markMine.visible = false; this.markSel.visible = false;
    this.scene.add(this.markMine, this.markSel);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.addEventListener('change', () => this.draw());
    this.controls.addEventListener('start', () => { cancelAnimationFrame(this.flyRaf); this.flight = null; }); // a touch or drag takes over from a flight

    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerleave', this.leave);
    el.addEventListener('pointerdown', this.pdown);
    el.addEventListener('pointerup', this.pup);
    const rm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.reduced = !!rm?.matches;
    rm?.addEventListener?.('change', this.onReduce);
    this.obs = new ResizeObserver(() => this.resize());
    this.obs.observe(host);
    this.resize();
  }

  private onReduce = (e: MediaQueryListEvent) => { this.reduced = e.matches; this.syncMotion(); };

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    const { left, right } = this.ev.insets?.() ?? { left: 0, right: 0 };
    this.camera.clearViewOffset();
    if (left || right) this.camera.setViewOffset(w, h, -(left - right) / 2, 0, w, h); // slide the picture into the open middle
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  private draw() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => { this.renderer.render(this.scene, this.camera); this.placeLabels(); });
  }

  private placeLabels() {
    this.camera.updateMatrixWorld();
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const { left, right } = this.ev.insets?.() ?? { left: 0, right: 0 };
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const l of [...this.labels, ...this.facLabels]) {
      const p = l.at.clone().project(this.camera);
      const x = ((p.x + 1) / 2) * w;
      let y = ((1 - p.y) / 2) * h;
      const visible = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 && !(left && x - (l.el.offsetWidth || 70) / 2 < left) && !(right && x + (l.el.offsetWidth || 70) / 2 > w - right);
      l.el.style.display = visible ? '' : 'none';
      if (!visible) continue;
      const lw = l.el.offsetWidth || 70, lh = l.el.offsetHeight || 24;
      for (let tries = 0; tries < 6; tries++) { // two labels never sit on top of each other: lift the later one
        const hit = placed.find((r) => x - lw / 2 < r.x1 && x + lw / 2 > r.x0 && y - lh < r.y1 && y > r.y0);
        if (!hit) break;
        y = hit.y0 - 2;
      }
      placed.push({ x0: x - lw / 2, x1: x + lw / 2, y0: y - lh, y1: y });
      l.el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
    }
  }

  /** Day or night. Night darkens the sky, lights the windows and the street lamps. */
  setNight(on: boolean) {
    this.night = on;
    this.life?.setNight(on);
    const k = on ? NIGHT : DAY;
    this.sky.dispose();
    this.sky = skyTexture(k.top, k.horizon);
    this.scene.background = this.sky;
    this.scene.fog!.color.setHex(k.horizon);
    this.groundMat.color.setHex(k.ground); this.plazaMat.color.setHex(k.plaza); this.lawnMat.color.setHex(k.lawn); this.courtMat.color.setHex(k.court); this.roadMat.color.setHex(k.road);
    this.hemi.intensity = k.hemi + (this.light ? 0.35 : 0); this.sun.intensity = k.sun; this.scene.environmentIntensity = k.env;
    this.glass.emissiveIntensity = k.glow; this.lampMat.emissiveIntensity = k.lamp;
    this.renderer.toneMappingExposure = k.exposure;
    this.fillerMat.color.setHex(k.filler); this.plaster.color.setHex(on ? 0x6f7888 : 0xffffff); this.frame.color.setHex(on ? 0x2b3038 : 0x4a5057); this.concrete.color.setHex(k.concrete); this.dark.color.setHex(k.trim);
    if (this.colourMap) this.setColours(this.colourMap); else this.draw();
  }
  get isNight() { return this.night; }

  /** Light mode for slow devices: no shadows, no glass reflections, normal pixel density. The scene looks flatter but moves smoothly. */
  setLight(on: boolean) {
    this.light = on;
    this.renderer.setPixelRatio(on ? 1 : Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = !on;
    this.sun.castShadow = !on;
    this.scene.environment = on ? null : this.envTex;
    this.glass.metalness = on ? 0.05 : 0.4;
    this.hemi.intensity = (this.night ? NIGHT : DAY).hemi + (on ? 0.35 : 0);
    this.scene.traverse((o) => { const m = (o as Mesh).material; if (Array.isArray(m)) m.forEach((x) => { x.needsUpdate = true; }); else if (m) m.needsUpdate = true; });
    this.resize();
    this.syncMotion();
    this.draw();
  }
  get isLight() { return this.light; }
  get isMoving() { return this.moving; }
  /** How many flat fronts of a saved plan a tower has, and how many have no flat, for tests. */
  layoutOf(block: string) { const f = this.towers.find((t) => t.name === block)?.fronts ?? []; return { fronts: f.length, empty: f.filter((x) => x.empty).length }; }

  private syncMotion() {
    const want = !!this.ev.motion && motionAllowed(this.light, this.reduced) && !!this.life;
    if (want === this.moving) return;
    this.moving = want;
    cancelAnimationFrame(this.anim);
    if (want) { this.lastFrame = 0; this.anim = requestAnimationFrame(this.tick); }
  }

  private tick = (now: number) => {
    if (!this.moving) return;
    this.anim = requestAnimationFrame(this.tick);
    if (now - this.lastFrame < 33) return; // about 30 pictures a second is plenty and easy on phones
    const dt = this.lastFrame ? Math.min(0.1, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now; this.clock += dt;
    this.life?.tick(this.clock, dt);
    this.renderer.render(this.scene, this.camera); this.placeLabels();
  };

  private clearWorld() {
    for (const lab of this.labels) lab.el.remove();
    this.labels = [];
    this.life = null;
    for (const c of [...this.world.children]) {
      this.world.remove(c);
      (c as Mesh).geometry?.dispose();
      (c as InstancedMesh).dispose?.();
    }
    for (const o of this.owned) o.dispose();
    this.owned = [];
    if (this.slabs) { this.scene.remove(this.slabs); this.slabs.geometry.dispose(); this.slabs.dispose(); this.slabs = null; }
  }

  private laid: TwinLayout | null = null;
  /** Draw the same society again, or one moved sideways, for tests: it happens for real whenever its data changes. */
  redraw(by = 0) { const l = this.laid; if (l) this.setLayout({ ...l, width: l.width + by * 2, flats: l.flats.map((f) => ({ ...f, x: f.x + by })) }); }

  setLayout(l: TwinLayout) {
    this.laid = l;
    this.clearWorld();
    this.flats = l.flats;
    this.towers = l.towers;
    this.index = new Map(l.flats.map((f, i) => [f.id, i]));
    const m = new Matrix4();
    const add = <T extends Mesh | InstancedMesh>(o: T, shadow = true): T => { o.castShadow = shadow; o.receiveShadow = true; this.world.add(o); return o; };

    // towers: concrete body with side windows, roof, thin base, fins and floor ledges on the front
    const fins: Matrix4[] = [], ledges: Matrix4[] = [], planters: Matrix4[] = [];
    const rt = seeded(5);
    for (const t of l.towers) {
      const mats = this.sideMaterials(t.width, t.height);
      const body = add(new Mesh(new BoxGeometry(t.width, t.height, t.depth), mats));
      body.position.set(t.x + t.width / 2, t.height / 2, 0);
      const roof = add(new Mesh(new BoxGeometry(t.width + 0.35, 0.22, t.depth + 0.35), this.dark));
      roof.position.set(t.x + t.width / 2, t.height + 0.11, 0);
      const plant = add(new Mesh(new BoxGeometry(t.width * 0.42, 0.55, t.depth * 0.5), this.concrete));
      plant.position.set(t.x + t.width * 0.35, t.height + 0.22 + 0.275, -0.3);
      if (t.height >= 5) { // a stepped crown and a mast on the taller towers
        const crown = add(new Mesh(new BoxGeometry(t.width * 0.66, 0.9, t.depth * 0.66), this.concrete));
        crown.position.set(t.x + t.width * 0.5, t.height + 0.22 + 0.45, 0.1);
        const band = add(new Mesh(new BoxGeometry(t.width * 0.62, 0.34, 0.06), this.glass), false);
        band.position.set(t.x + t.width * 0.5, t.height + 0.22 + 0.5, t.depth * 0.33 + 0.12);
        const mast = add(new Mesh(new CylinderGeometry(0.03, 0.05, 2.4, 8), this.dark));
        mast.position.set(t.x + t.width * 0.5, t.height + 0.22 + 0.9 + 1.2, 0.1);
      }
      const base = add(new Mesh(new BoxGeometry(t.width + 0.9, 0.14, t.depth + 0.9), this.dark));
      base.position.set(t.x + t.width / 2, 0.07, 0);
      const cols = Math.round(t.width / CELL_W), rows = Math.round(t.height / CELL_H);
      const real = t.fronts.length > 0; // a saved plan: its own windows and balconies instead of the standard fins
      if (real) this.buildFronts(t, add);
      const finRows = real ? t.plainRows : [t.height / 2], finH = real ? CELL_H : t.height;
      for (const y of finRows) for (let i = 0; i <= cols; i++) fins.push(new Matrix4().compose(new Vector3(t.x + i * CELL_W, y, TOWER_DEPTH / 2 + 0.03), IDENTITY, new Vector3(0.1, finH, 0.26)));
      if (real) for (let r = 0; r <= rows; r++) for (const s of [-1, 1]) ledges.push(new Matrix4().compose(new Vector3(t.x + t.width / 2, r * CELL_H, s * (TOWER_DEPTH / 2 + 0.08)), IDENTITY, new Vector3(t.width + 0.06, 0.05, 0.2)));
      else for (let r = 0; r <= rows; r++) ledges.push(new Matrix4().compose(new Vector3(t.x + t.width / 2, r * CELL_H, TOWER_DEPTH / 2 + 0.09), IDENTITY, new Vector3(t.width + 0.1, 0.07, 0.36)));
      if (!real) for (let r = 3; r < rows; r += 3) { // green terraces: planter boxes on some floors, a different pattern on each tower
        for (let i = 0; i < cols; i++) if (rt() < 0.55) planters.push(new Matrix4().compose(new Vector3(t.x + (i + 0.5) * CELL_W, r * CELL_H + 0.1, TOWER_DEPTH / 2 + 0.3), IDENTITY, new Vector3(CELL_W * 0.86, 0.2, 0.5)));
      }
      if (t.height >= 5 && Math.round(t.x) % 2 === 0) { // a roof garden on some towers
        const garden = add(new Mesh(new BoxGeometry(t.width * 0.9, 0.12, t.depth * 0.9), this.gardenMat), false);
        garden.position.set(t.x + t.width / 2, t.height + 0.3, 0);
      }
      const el = document.createElement('div');
      el.className = 'twin-label';
      el.textContent = t.name;
      el.setAttribute('aria-hidden', 'true');
      this.host.appendChild(el);
      this.labels.push({ el, at: new Vector3(t.x + t.width / 2, t.height + 1.1, 0) });
    }
    const trim = (ms: Matrix4[]) => { const mesh = add(new InstancedMesh(new BoxGeometry(1, 1, 1), this.concrete, ms.length)); ms.forEach((x, i) => mesh.setMatrixAt(i, x)); return mesh; };
    if (fins.length) trim(fins);
    if (ledges.length) trim(ledges);
    if (planters.length) { const pm = add(new InstancedMesh(new BoxGeometry(1, 1, 1), this.gardenMat, planters.length)); planters.forEach((x, i) => pm.setMatrixAt(i, x)); }

    if (l.flats.length) {
      const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), this.glass, l.flats.length);
      l.flats.forEach((f, i) => { m.compose(new Vector3(f.x, f.y, f.z), IDENTITY, new Vector3(f.w, f.h, f.d)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new Color(NEUTRAL_COLOUR)); });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.slabs = mesh;
      this.buildSurroundings(l);
      this.syncMotion();
      if (this.colourMap) this.setColours(this.colourMap);
    }

    const w = Math.max(l.width, 4), h = Math.max(l.height, 3);
    this.center.set(l.width / 2, h / 2.3, 0);
    // the sun's shadow box follows the society
    this.sun.position.set(this.center.x - 34, 58, 40);
    this.sun.target.position.set(this.center.x, 0, 2);
    const sc = this.sun.shadow.camera;
    const reach = Math.max(30, w / 2 + 26);
    sc.left = -reach; sc.right = reach; sc.top = reach * 0.8; sc.bottom = -reach * 0.8; sc.near = 5; sc.far = 160;
    sc.updateProjectionMatrix();

    const dist = Math.max((w + 22) * 1.1, h * 2.2, 24);
    const old = this.rest, home = !old || this.introOn || (!this.focus && !this.flight && this.camera.position.distanceTo(old.pos) < 0.05 && this.controls.target.distanceTo(old.target) < 0.05);
    this.controls.minDistance = 4; this.controls.maxDistance = dist * 3;
    const rest = new Vector3(this.center.x - dist * 0.2, this.center.y + dist * 0.55, dist * 0.95);
    this.rest = { pos: rest.clone(), target: this.center.clone() };
    if (this.ev.intro && !this.introDone && l.flats.length) {
      this.introDone = true;
      this.controls.target.copy(this.center);
      this.fly(rest.clone().multiplyScalar(1).add(new Vector3(-dist * 0.35, dist * 0.55, dist * 0.7)), rest);
    } else if (home) {
      this.introOn = false;
      this.controls.target.copy(this.center);
      this.camera.position.copy(rest);
      this.controls.update();
      this.draw();
    } else if (this.flight?.to[0].equals(old!.pos)) this.showAll(); // on the way back to the whole society: go to the new one
    // someone is looking at something: new data must not throw them back, so the view moves along with what it shows
    else if (this.focus) { this.follow(); this.draw(); }
    else this.slide(this.center.clone().sub(old!.target).setY(0));
  }

  /** What the view was last sent to, and where that stood. */
  private focus: { id: string; at: Vector3; ring: boolean } | null = null;
  private flight: { from: Vector3[]; to: Vector3[] } | null = null;
  private introOn = false;
  /** Moves the whole view, and a flight under way, by the same amount. */
  private slide(by: Vector3) {
    for (const v of [this.camera.position, this.controls.target, ...(this.flight ? [...this.flight.from, ...this.flight.to] : [])]) v.add(by);
    if (!this.flight) this.controls.update();
    this.draw();
  }
  /** After the society was drawn again: stay with the flat or facility the view was sent to, wherever it stands now. */
  private follow() {
    const f = this.focus, p = f && this.placeOf(f.id);
    if (!f || !p || p.at.distanceTo(f.at) < 1e-3) return;
    this.slide(p.at.clone().sub(f.at));
    f.at = p.at.clone();
    if (f.ring && this.pulse) this.setPulse(p.at, p.ring);
  }


  /** The outside of a tower with a saved plan: plastered walls with the plan's windows, frames, balconies and railings, on both sides. */
  private buildFronts(t: TwinTower, add: <T extends Mesh | InstancedMesh>(o: T, shadow?: boolean) => T) {
    const walls: Matrix4[] = [], tones: number[] = [], frames: Matrix4[] = [], slabs: Matrix4[] = [], glass: Matrix4[] = [], panes: Matrix4[] = [];
    const box = (x1: number, x2: number, y1: number, y2: number, z: number, d: number) => new Matrix4().compose(new Vector3((x1 + x2) / 2, (y1 + y2) / 2, z), IDENTITY, new Vector3(Math.max(0.001, x2 - x1), Math.max(0.001, y2 - y1), d));
    for (const f of t.fronts) {
      const s = f.back ? -1 : 1, z0 = s * (TOWER_DEPTH / 2), y0 = f.y - CELL_H / 2, a = f.x - f.w / 2, b = f.x + f.w / 2;
      if (f.empty) panes.push(box(a + 0.03, b - 0.03, y0 + 0.05, y0 + CELL_H - 0.05, z0, 0.12)); // rooms behind the windows, but no flat to open
      const wall = (x1: number, x2: number, y1: number, y2: number) => { if (x2 - x1 > 0.004 && y2 - y1 > 0.004) { walls.push(box(x1, x2, y1, y2, z0 + s * 0.075, 0.09)); tones.push(f.tone); } };
      const holes = [...f.balconies.map(([p, q]) => ({ p: p + 0.03, q: q - 0.03, sill: 0.03, tall: true })), ...f.windows.filter(([p, q]) => !f.balconies.some(([u, v]) => p < v && q > u)).map(([p, q]) => ({ p, q, sill: 0.3, tall: false }))]
        .map((h) => ({ ...h, p: Math.max(a + 0.02, h.p), q: Math.min(b - 0.02, h.q) })).filter((h) => h.q - h.p > 0.03).sort((p, q) => p.p - q.p);
      let x = a; const top = y0 + CELL_H * 0.86;
      for (const h of holes) {
        const p = Math.max(x, h.p); if (h.q <= p) continue;
        wall(x, p, y0, y0 + CELL_H); wall(p, h.q, y0, y0 + h.sill); wall(p, h.q, top, y0 + CELL_H);
        const n = Math.max(1, Math.round((h.q - p) / 0.33)), zf = z0 + s * 0.08;
        for (let i = 0; i <= n; i++) { const c = p + ((h.q - p) * i) / n; frames.push(box(c - 0.008, c + 0.008, y0 + h.sill, top, zf, 0.04)); }
        frames.push(box(p, h.q, top - 0.018, top, zf, 0.04), box(p, h.q, y0 + h.sill, y0 + h.sill + 0.018, zf, 0.04));
        if (!h.tall) slabs.push(box(p - 0.02, h.q + 0.02, y0 + h.sill - 0.025, y0 + h.sill, z0 + s * 0.13, 0.07), box(p - 0.03, h.q + 0.03, top + 0.01, top + 0.03, z0 + s * 0.17, 0.14)); // a sill and a small sunshade
        x = h.q;
      }
      wall(x, b, y0, y0 + CELL_H);
      for (const [p, q] of f.balconies) {
        const out = 0.34, zo = z0 + s * (0.12 + out), u = Math.max(a, p - 0.02), v = Math.min(b, q + 0.02), rail = y0 + 0.4;
        slabs.push(box(u, v, y0 - 0.03, y0 + 0.03, z0 + s * (0.12 + out / 2), out));
        glass.push(box(u + 0.01, v - 0.01, y0 + 0.05, rail, zo - s * 0.02, 0.012));
        frames.push(box(u, v, rail, rail + 0.02, zo - s * 0.02, 0.03));
        for (const e of [u + 0.01, v - 0.01]) { glass.push(box(e - 0.005, e + 0.005, y0 + 0.05, rail, z0 + s * (0.12 + out / 2), out - 0.04)); frames.push(box(e - 0.01, e + 0.01, rail, rail + 0.02, z0 + s * (0.12 + out / 2), out - 0.02), box(e - 0.01, e + 0.01, y0 + 0.03, rail, zo - s * 0.02, 0.02)); }
      }
    }
    const many = (ms: Matrix4[], mat: Material, shadow = true) => { if (!ms.length) return null; const mesh = add(new InstancedMesh(new BoxGeometry(1, 1, 1), mat, ms.length), shadow); ms.forEach((x, i) => mesh.setMatrixAt(i, x)); return mesh; };
    const w = many(walls, this.plaster), tone = [new Color(0xe9dfcf), new Color(0xd3bfa5)];
    if (w) tones.forEach((k, i) => w.setColorAt(i, tone[k]));
    many(frames, this.frame, false); many(slabs, this.concrete); many(glass, this.railGlass, false);
    const e = many(panes, this.glass, false);
    if (e) panes.forEach((_, i) => e.setColorAt(i, new Color(0x8296a5)));
  }

  private flyRaf = 0;
  /** Smooth move of the camera and what it looks at. With less-motion on (or `jump`) it just goes there. */
  private flyCamera(pos: Vector3, target: Vector3, jump = false) {
    cancelAnimationFrame(this.flyRaf); cancelAnimationFrame(this.raf); this.flight = null; this.introOn = false;
    pos = pos.clone(); target = target.clone();
    if (jump || this.reduced) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); this.draw(); return; }
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone(), start = performance.now(), ms = 1400;
    this.flight = { from: [p0, t0], to: [pos, target] };
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camera.position.lerpVectors(p0, pos, e);
      this.controls.target.lerpVectors(t0, target, e);
      this.controls.update();
      this.renderer.render(this.scene, this.camera); this.placeLabels();
      if (k < 1) this.flyRaf = requestAnimationFrame(step); else this.flight = null;
    };
    this.flyRaf = requestAnimationFrame(step);
  }

  /** Where a flat or facility stands, where to see it from, and the size of its ring. */
  private placeOf(id: string): { at: Vector3; from: Vector3; ring: number } | null {
    const fac = isFacilityId(id) ? this.facs.find((x) => x.id === id) : undefined;
    if (fac) { const at = new Vector3(fac.x, Math.max(fac.h, 0.6) / 2, fac.z); return { at, from: at.clone().add(new Vector3(9, Math.max(fac.h, 2) * 0.6 + 3, 9)), ring: Math.max(fac.w, fac.d) * 0.7 + 0.8 }; }
    const f = this.flats[this.index.get(id) ?? -1];
    if (!f) return null;
    const at = new Vector3(f.x, f.y, f.z + Math.sign(f.z) * 0.1);
    return { at, from: at.clone().add(new Vector3(0, 0.9, Math.sign(f.z) * 7)), ring: Math.max(f.w, f.h) * 0.75 }; // a flat at the back is seen from the back
  }

  /** Fly to a flat or facility and put a pulsing ring on it. False if we do not have it (nothing moves). */
  focusOn(id: string, jump = false, ring = true): boolean {
    const p = this.placeOf(id);
    if (!p) return false;
    this.focus = { id, at: p.at.clone(), ring };
    this.flyCamera(p.from, p.at, jump);
    if (ring) this.setPulse(p.at, p.ring); else this.setPulse(null, 0);
    return true;
  }
  /** Back to the whole-society view. */
  showAll(jump = false) {
    this.setPulse(null, 0); this.focus = null;
    if (this.rest) this.flyCamera(this.rest.pos, this.rest.target, jump);
  }
  private setPulse(at: Vector3 | null, size: number) {
    if (this.pulse) { cancelAnimationFrame(this.pulse.raf); this.scene.remove(this.pulse.mesh); this.pulse.mesh.geometry.dispose(); (this.pulse.mesh.material as Material).dispose(); this.pulse = null; }
    if (!at) { this.draw(); return; }
    const mesh = new Mesh(new RingGeometry(0.82, 1, 48), new MeshBasicMaterial({ color: 0xe0482f, transparent: true, opacity: 0.9, depthTest: false }));
    mesh.renderOrder = 10; mesh.position.copy(at); mesh.scale.setScalar(size);
    this.scene.add(mesh);
    const pulse = { mesh, base: size, raf: 0 };
    this.pulse = pulse;
    if (this.reduced) { this.draw(); return; } // less motion: a still ring
    const tick = (now: number) => {
      const k = (now % 1200) / 1200;
      mesh.scale.setScalar(pulse.base * (1 + 0.5 * k));
      (mesh.material as MeshBasicMaterial).opacity = 0.9 * (1 - k);
      mesh.lookAt(this.camera.position);
      this.renderer.render(this.scene, this.camera); this.placeLabels();
      pulse.raf = requestAnimationFrame(tick);
    };
    pulse.raf = requestAnimationFrame(tick);
  }
  /** True while a ring is shown, for tests. */
  get pulsing() { return !!this.pulse; }
  /** Where the camera is looking right now, for tests. */
  get lookingAt() { return this.controls.target.clone(); }

  // ---- photo mode and fly-through recording ----
  /** Measure again after panels appear or hide (they change how the view is framed). */
  refreshLayout() { this.resize(); }
  /** The longest side, in pixels, this device can draw a picture at. */
  get maxSide(): number {
    const gl = this.renderer.getContext();
    const dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | null;
    return Math.min(this.renderer.capabilities.maxTextureSize, dims ? Math.min(dims[0], dims[1]) : 4096);
  }
  getView(): View {
    const p = this.camera.position, t = this.controls.target;
    return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
  }
  setView(v: View, jump = false) { this.focus = null; this.flyCamera(new Vector3(...v.pos), new Vector3(...v.target), jump); }
  /** The society's own camera path, for the recorder: from high above to street level in front. */
  get restView(): View | null { return this.rest ? { pos: [this.rest.pos.x, this.rest.pos.y, this.rest.pos.z], target: [this.rest.target.x, this.rest.target.y, this.rest.target.z] } : null; }

  /** The view as a PNG, drawn at w by h pixels (the shape of the screen). The alert ring and the place names are not in the picture. */
  async snapshot(w: number, h: number): Promise<Blob> {
    const r = this.renderer, canvas = r.domElement;
    const ratio = r.getPixelRatio(), size = r.getSize(new Vector2());
    const ring = this.pulse?.mesh, ringWas = ring?.visible;
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.flyRaf);
    try {
      if (ring) ring.visible = false;
      r.setPixelRatio(1); r.setSize(w, h, false);
      r.render(this.scene, this.camera);
      return await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('This device could not draw a picture that big. Try a smaller size.'))), 'image/png'));
    } finally {
      if (ring && ringWas !== undefined) ring.visible = ringWas;
      r.setPixelRatio(ratio); r.setSize(size.x, size.y, false);
      this.resize();
    }
  }

  /** True when this browser can record the canvas as a video. */
  get canRecord(): boolean {
    return typeof MediaRecorder !== 'undefined' && typeof this.renderer.domElement.captureStream === 'function' && VIDEO_TYPES.some((t) => MediaRecorder.isTypeSupported(t.mime));
  }

  /** Records the camera flying along a path. Aborting the signal stops it and throws an AbortError. Nothing is uploaded. */
  async record(path: CamPath, o: { onProgress: (k: number) => void; signal: AbortSignal }): Promise<{ blob: Blob; ext: 'webm' | 'mp4' }> {
    const canvas = this.renderer.domElement;
    const type = this.canRecord ? VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t.mime)) : undefined;
    if (!type) throw new Error('This browser cannot record video. Try Chrome, Edge or Firefox on a computer.');
    cancelAnimationFrame(this.flyRaf); cancelAnimationFrame(this.raf);
    const was = this.getView();
    const ring = this.pulse?.mesh, ringWas = ring?.visible;
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise<void>((ok) => { rec.onstop = () => ok(); });
    let raf = 0, cancelled = false;
    try {
      if (ring) ring.visible = false;
      this.controls.enabled = false;
      rec.start(250);
      const t0 = performance.now(), ms = path.seconds * 1000;
      await new Promise<void>((ok) => {
        const step = (now: number) => {
          if (o.signal.aborted) { cancelled = true; ok(); return; }
          const k = Math.min(1, (now - t0) / ms), v = samplePath(path.points, k);
          this.camera.position.set(...v.pos); this.controls.target.set(...v.target); this.controls.update();
          this.renderer.render(this.scene, this.camera); this.placeLabels();
          o.onProgress(k);
          if (k >= 1) { ok(); return; }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      });
      if (!cancelled) await new Promise((r) => setTimeout(r, 300)); // let the last frame reach the recorder
    } finally {
      cancelAnimationFrame(raf);
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      this.controls.enabled = true;
      if (ring && ringWas !== undefined) ring.visible = ringWas;
      this.setView(was, true);
    }
    if (cancelled || o.signal.aborted) throw new DOMException('Recording cancelled', 'AbortError');
    return { blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext };
  }

  /** A short, calm camera move from high and far to the resting view. */
  private fly(from: Vector3, to: Vector3) {
    const start = performance.now(), ms = 1700;
    this.introOn = true;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - k, 3);
      this.camera.position.lerpVectors(from, to, e);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.placeLabels();
      if (k < 1) this.raf = requestAnimationFrame(step); else this.introOn = false;
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(step);
  }

  private sideMaterials(width: number, height: number): Material[] {
    const side = (reps: number) => { const t = this.facade.clone(); t.needsUpdate = true; t.repeat.set(reps, Math.max(1, Math.round(height / CELL_H))); this.owned.push(t); const mat = new MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.1 }); this.owned.push(mat); return mat; };
    const sides = side(Math.max(1, Math.round(TOWER_DEPTH / CELL_W)));
    const back = side(Math.max(1, Math.round(width / CELL_W)));
    // order: +x, -x, +y (roof), -y, +z (front, covered by the flat panes), -z (back)
    return [sides, sides, this.dark, this.dark, this.concrete, back];
  }

  /** Plaza, road with lamps, lawns, trees and plain blocks around. Decoration only: it stands for nothing real. */
  private buildSurroundings(l: TwinLayout) {
    const rnd = seeded(11);
    const cx = l.width / 2;
    const span = l.width + 70;
    const m = new Matrix4();
    const plane = (mat: Material, w: number, d: number, x: number, z: number, y: number) => { const p = new Mesh(new PlaneGeometry(w, d), mat); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; this.world.add(p); return p; };
    const front = TOWER_DEPTH / 2;
    plane(this.plazaMat, l.width + 16, 24, cx, front - 0.5, 0.004);       // paved plaza under and around the towers
    plane(this.dark, span, 1.3, cx, front + 9.1, 0.012);                    // pavement
    plane(this.roadMat, span, 4, cx, front + 11.75, 0.012);                  // road
    plane(this.dark, span, 1.3, cx, front + 14.4, 0.012);                   // pavement across
    plane(this.lawnMat, span, 70, cx, front + 50, 0.006);                   // lawn beyond the road
    plane(this.lawnMat, span, 14, cx, -front - 13.5, 0.006);                // lawn behind
    // the walled compound: green courtyard, a ring road round the towers, paths
    this.cw = l.width;
    const x0 = -13, x1 = l.width + 13, zf = front + 8.8, zb = -front - 12;
    plane(this.courtMat, x1 - x0, zf - zb, (x0 + x1) / 2, (zf + zb) / 2, 0.008);
    const ring = (w: number, d: number, x: number, z: number) => plane(this.roadMat, w, d, x, z, 0.014);
    ring(x1 - x0 - 3, 2.2, (x0 + x1) / 2, front + 3);          // front inner road
    ring(x1 - x0 - 3, 2.2, (x0 + x1) / 2, zb + 2.5);           // back inner road
    ring(2.2, zf - zb - 3, x0 + 2, (zf + zb) / 2);              // left inner road
    ring(2.2, zf - zb - 3, x1 - 2, (zf + zb) / 2);              // right inner road
    plane(this.plazaMat, l.width + 4, front * 2 + 3, cx, 0, 0.01); // paved forecourt under the towers
    const dashes = new InstancedMesh(new PlaneGeometry(1.1, 0.09), new MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.9 }), Math.floor(span / 2.4));
    this.owned.push(dashes.material as Material);
    for (let i = 0; i < dashes.count; i++) { m.compose(new Vector3(cx - span / 2 + 1 + i * 2.4, 0.016, front + 11.75), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2), new Vector3(1, 1, 1)); dashes.setMatrixAt(i, m); }
    this.world.add(dashes);

    // street lamps along the pavement
    const lampN = Math.floor(span / 7);
    const poles = new InstancedMesh(new CylinderGeometry(0.03, 0.04, 2.2, 8), this.dark, lampN);
    const heads = new InstancedMesh(new SphereGeometry(0.11, 10, 8), this.lampMat, lampN);
    for (let i = 0; i < lampN; i++) {
      const x = cx - span / 2 + 3 + i * 7;
      m.compose(new Vector3(x, 1.1, front + 9.2), IDENTITY, new Vector3(1, 1, 1)); poles.setMatrixAt(i, m);
      m.compose(new Vector3(x, 2.25, front + 9.2), IDENTITY, new Vector3(1, 1, 1)); heads.setMatrixAt(i, m);
    }
    poles.castShadow = true; this.world.add(poles, heads);

    // courtyard life: palms, a fountain, benches, a play area, parked cars and small figures. Still, decoration only.
    const palmTrunk = new MeshStandardMaterial({ color: 0x8a6f52, roughness: 1 }), palmLeaf = new MeshStandardMaterial({ color: 0x4e8f4a, roughness: 0.9 });
    this.owned.push(palmTrunk, palmLeaf);
    const palmPts: [number, number][] = [];
    for (let i = 0; i < 16; i++) palmPts.push([x0 + 4 + i * ((x1 - x0 - 8) / 15), front + 8.1]);
    for (let i = 0; i < 10; i++) palmPts.push([x0 + 4 + i * ((x1 - x0 - 8) / 9), zb + 4.4]);
    const pt = new InstancedMesh(new CylinderGeometry(0.06, 0.1, 1, 6), palmTrunk, palmPts.length);
    const pf = new InstancedMesh(new ConeGeometry(0.9, 0.35, 7), palmLeaf, palmPts.length);
    palmPts.forEach(([x, z], i) => {
      const hh = 1.7 + rnd() * 0.7;
      m.compose(new Vector3(x, hh / 2, z), IDENTITY, new Vector3(1, hh, 1)); pt.setMatrixAt(i, m);
      m.compose(new Vector3(x, hh + 0.1, z), IDENTITY, new Vector3(1, 1, 1)); pf.setMatrixAt(i, m);
    });
    pt.castShadow = true; pf.castShadow = true; this.world.add(pt, pf);
    const fx = cx, fz = -front - 5;
    const basin = new Mesh(new CylinderGeometry(1.6, 1.7, 0.3, 28), this.plazaMat); basin.position.set(fx, 0.15, fz);
    const water = new Mesh(new CylinderGeometry(1.4, 1.4, 0.05, 28), new MeshStandardMaterial({ color: 0x59bfe6, roughness: 0.1, metalness: 0.1 }));
    water.position.set(fx, 0.3, fz);
    const jet = new Mesh(new CylinderGeometry(0.06, 0.1, 0.9, 8), this.concrete); jet.position.set(fx, 0.7, fz);
    this.owned.push(water.material as Material);
    this.world.add(basin, water, jet);
    const benchMat = new MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.8 });
    const bench = new InstancedMesh(new BoxGeometry(1.3, 0.14, 0.38), benchMat, 10);
    this.owned.push(benchMat);
    for (let i = 0; i < 10; i++) { m.compose(new Vector3(x0 + 7 + i * ((x1 - x0 - 14) / 9), 0.28, zb + 7.5), IDENTITY, new Vector3(1, 1, 1)); bench.setMatrixAt(i, m); }
    this.world.add(bench);
    const playMat = [0x6f7f8c, 0xb9a98f, 0x7d8f78].map((c) => { const q = new MeshStandardMaterial({ color: c, roughness: 0.6 }); this.owned.push(q); return q; });
    for (let i = 0; i < 3; i++) { const pm = new Mesh(new BoxGeometry(0.9, 0.5 + i * 0.35, 0.9), playMat[i]); pm.position.set(x1 - 6 + i * 1.3, (0.5 + i * 0.35) / 2, zb + 8); pm.castShadow = true; this.world.add(pm); }
    const fountainAt = { fx, fz };
    const life = buildLife({ cx, span, front, x0, x1, zf, zb, fx: fountainAt.fx, fz: fountainAt.fz, rnd });
    this.life = life; this.owned.push(...(life.owned as (Material | Texture)[]));
    this.world.add(life.group);
    life.setNight(this.night); life.tick(this.clock, 0);

    // trees: a trunk and two soft crowns, a few greens
    const spots: Vector3[] = [];
    for (let i = 0; i < 26; i++) spots.push(new Vector3(x0 + 3.5 + rnd() * (x1 - x0 - 7), 0, i % 2 ? zb + 4.5 + rnd() * 2 : front + 4.9 + rnd() * 0.5)); // courtyard
    for (let i = 0; i < 12; i++) spots.push(new Vector3(i % 2 ? x0 + 4.2 : x1 - 4.2, 0, zb + 5 + rnd() * (zf - zb - 10)));
    for (let i = 0; i < 34; i++) spots.push(new Vector3(cx + (rnd() - 0.5) * (l.width + 80), 0, front + 17 + rnd() * 22));
    for (let i = 0; i < 14; i++) spots.push(new Vector3(cx + (rnd() - 0.5) * (l.width + 40), 0, -front - 6 - rnd() * 8));
    for (let i = 0; i < 10; i++) spots.push(new Vector3(cx - l.width / 2 + rnd() * l.width, 0, front + 2.6 + rnd() * 0.8)); // along the plaza edge
    const trunkMat = new MeshStandardMaterial({ color: 0x6b5a4a, roughness: 1 });
    const crownMat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    this.owned.push(trunkMat, crownMat);
    const trunks = new InstancedMesh(new CylinderGeometry(0.07, 0.11, 1, 8), trunkMat, spots.length);
    const crownA = new InstancedMesh(new IcosahedronGeometry(1, 1), crownMat, spots.length);
    const crownB = new InstancedMesh(new IcosahedronGeometry(1, 1), crownMat, spots.length);
    const greens = [0x5f8a5a, 0x6f9a62, 0x517d51, 0x7ca066, 0x648f5c].map((c) => new Color(c));
    spots.forEach((p, i) => {
      const s = 0.6 + rnd() * 0.6, trunk = 0.9 * s;
      m.compose(new Vector3(p.x, trunk / 2, p.z), IDENTITY, new Vector3(s, trunk, s)); trunks.setMatrixAt(i, m);
      m.compose(new Vector3(p.x, trunk + 0.55 * s, p.z), IDENTITY, new Vector3(0.75 * s, 0.7 * s, 0.75 * s)); crownA.setMatrixAt(i, m);
      m.compose(new Vector3(p.x + 0.2 * s, trunk + 1.05 * s, p.z - 0.1 * s), IDENTITY, new Vector3(0.52 * s, 0.5 * s, 0.52 * s)); crownB.setMatrixAt(i, m);
      const c = greens[Math.floor(rnd() * greens.length)]; crownA.setColorAt(i, c); crownB.setColorAt(i, c);
    });
    for (const t of [trunks, crownA, crownB]) { t.castShadow = true; t.receiveShadow = true; this.world.add(t); }

    // plain light blocks far behind and beside, to suggest a city without drawing one
    const fillers: { x: number; z: number; w: number; d: number; h: number }[] = [];
    for (let i = 0; i < 56; i++) {
      const x = cx + (rnd() - 0.5) * (l.width + 170);
      const z = -front - 26 - rnd() * 80;
      fillers.push({ x, z, w: 3 + rnd() * 5, d: 3 + rnd() * 5, h: 3 + rnd() * rnd() * Math.max(10, l.height * 1.1) });
    }
    for (let i = 0; i < 22; i++) { // white blocks beside and behind the compound
      const left = i % 2 === 0;
      fillers.push({ x: left ? x0 - 5 - rnd() * 22 : x1 + 5 + rnd() * 22, z: zb - 4 + rnd() * (zf - zb + 30), w: 4 + rnd() * 5, d: 4 + rnd() * 5, h: 3 + rnd() * 9 });
    }
    const blocks = new InstancedMesh(new BoxGeometry(1, 1, 1), this.fillerMat, fillers.length);
    fillers.forEach((f, i) => { m.compose(new Vector3(f.x, f.h / 2, f.z), IDENTITY, new Vector3(f.w, f.h, f.d)); blocks.setMatrixAt(i, m); const g = 0.82 + rnd() * 0.14; blocks.setColorAt(i, new Color(g, g + 0.01, g + 0.02)); });
    blocks.receiveShadow = true; this.world.add(blocks);
  }

  /** The society's amenities, parking, gates and water tank. Call again whenever their live status changes. */
  setFacilities(list: TwinFacility[]) {
    for (const c of [...this.facGroup.children]) this.facGroup.remove(c);
    for (const o of this.facOwned) o.dispose();
    this.facOwned = [];
    for (const l of this.facLabels) l.el.remove();
    this.facLabels = [];
    this.facs = list;
    this.buildWall(list);
    for (const f of list) {
      this.facGroup.add(buildFacility(f, { concrete: this.concrete, dark: this.dark, glass: this.glass }, this.facOwned));
      const el = document.createElement('div');
      el.className = 'twin-label twin-label-fac';
      const dot = document.createElement('i');
      dot.className = `twin-status twin-status-${f.tone}`;
      el.append(dot, document.createTextNode(f.title));
      el.setAttribute('aria-hidden', 'true');
      this.host.appendChild(el);
      this.facLabels.push({ el, at: new Vector3(f.x, f.h + 0.9, f.z) });
    }
    if (this.focus) this.follow();
    this.draw();
  }

  /** The compound wall, with an opening wherever a gate stands. Decoration, like the roads. */
  private buildWall(list: TwinFacility[]) {
    if (!this.cw) return;
    const wallMat = new MeshStandardMaterial({ color: 0xc9a79a, roughness: 0.9 });
    const capMat = new MeshStandardMaterial({ color: 0xe6d6cc, roughness: 0.8 });
    this.facOwned.push(wallMat, capMat);
    const x0 = -13, x1 = this.cw + 13, zf = TOWER_DEPTH / 2 + 8.8, zb = -TOWER_DEPTH / 2 - 12, hgt = 0.9, t = 0.35;
    const seg = (w: number, d: number, x: number, z: number) => {
      const g = new BoxGeometry(w, hgt, d), c = new BoxGeometry(w + 0.1, 0.1, d + 0.1);
      this.facOwned.push(g, c);
      const a = new Mesh(g, wallMat), b = new Mesh(c, capMat);
      a.position.set(x, hgt / 2, z); b.position.set(x, hgt + 0.05, z); a.castShadow = true; a.receiveShadow = true;
      this.facGroup.add(a, b);
    };
    const gaps = list.filter((f) => f.kind === 'gate').map((f) => [f.x - 2.4, f.x + 2.4]).sort((a, b) => a[0] - b[0]);
    let from = x0;
    for (const [a, b] of gaps) { if (a > from) seg(a - from, t, (a + from) / 2, zf); from = Math.max(from, b); }
    if (x1 > from) seg(x1 - from, t, (x1 + from) / 2, zf);
    seg(x1 - x0, t, (x0 + x1) / 2, zb);
    seg(t, zf - zb, x0, (zf + zb) / 2);
    seg(t, zf - zb, x1, (zf + zb) / 2);
  }

  /** Base colours by flat id (a hex number). Flats not in the map are neutral. */
  setColours(map: Map<string, number>) {
    this.colourMap = map;
    if (!this.slabs) return;
    const c = new Color();
    const gain = this.night ? 2.6 : 1; // at night the colours are lifted so they stay readable against the dark
    this.flats.forEach((f, i) => { c.setHex(map.get(f.id) ?? NEUTRAL_COLOUR).multiplyScalar(gain); this.slabs!.setColorAt(i, c); });
    if (this.slabs.instanceColor) this.slabs.instanceColor.needsUpdate = true;
    this.draw();
  }

  private place(mark: LineSegments, id: string | null) {
    const f = id ? this.flats[this.index.get(id) ?? -1] : undefined;
    mark.visible = !!f;
    if (f) { mark.position.set(f.x, f.y, f.z); mark.scale.set(f.w + 0.1, f.h + 0.1, f.d + 0.14); }
  }
  setMine(id: string | null) { this.place(this.markMine, id); this.draw(); }
  setSelected(id: string | null) {
    const fac = isFacilityId(id) ? this.facs.find((x) => x.id === id) : undefined;
    if (fac) { this.markSel.visible = true; this.markSel.position.set(fac.x, Math.max(fac.h, 0.6) / 2, fac.z); this.markSel.scale.set(fac.w + 0.4, Math.max(fac.h, 0.6) + 0.3, fac.d + 0.4); }
    else this.place(this.markSel, id);
    this.draw();
  }

  private pick(e: PointerEvent): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    // a tower with a saved plan has flats on two sides: only the side you look at can be tapped, never a flat through the building
    const planned = new Set(this.towers.filter((t) => t.fronts.length).map((t) => t.name));
    const flat = this.slabs ? this.ray.intersectObject(this.slabs).find((h) => { const f = this.flats[h.instanceId ?? -1]; return f && seenFrom(f, this.ray.ray.direction.z, planned.has(f.block)); }) : undefined;
    const fac = this.ray.intersectObjects(this.facGroup.children, true)[0];
    let facId: string | null = null;
    for (let o: Object3D | null = fac ? fac.object : null; o && !facId; o = o.parent) if (typeof o.userData.fid === 'string') facId = o.userData.fid;
    if (facId && (!flat || fac!.distance < flat.distance)) return facId;
    return flat && flat.instanceId !== undefined ? this.flats[flat.instanceId]?.id ?? null : null;
  }
  private move = (e: PointerEvent) => { if (e.buttons === 0) this.ev.onHover(this.pick(e), e.clientX, e.clientY); };
  private leave = () => this.ev.onHover(null, 0, 0);
  private pdown = (e: PointerEvent) => { this.down = { x: e.clientX, y: e.clientY }; };
  private pup = (e: PointerEvent) => {
    const d = this.down; this.down = null;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) this.ev.onSelect(this.pick(e)); // a tap, not a drag
  };

  /** Where a flat is on the screen right now (client pixels), for tests and for placing the card. */
  screenPointOf(id: string): { x: number; y: number } | null {
    const fac = isFacilityId(id) ? this.facs.find((x) => x.id === id) : undefined;
    const f = fac ? undefined : this.flats[this.index.get(id) ?? -1];
    if (!f && !fac) return null;
    this.camera.updateMatrixWorld();
    const p = (fac ? new Vector3(fac.x, Math.max(fac.h, 0.6) * 0.6, fac.z + fac.d / 2) : new Vector3(f!.x, f!.y, f!.z + Math.sign(f!.z) * 0.1)).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  dispose() {
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.anim); cancelAnimationFrame(this.flyRaf); this.setPulse(null, 0); this.moving = false;
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.removeEventListener?.('change', this.onReduce);
    this.obs.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.move); el.removeEventListener('pointerleave', this.leave); el.removeEventListener('pointerdown', this.pdown); el.removeEventListener('pointerup', this.pup);
    this.controls.dispose();
    this.setFacilities([]);
    this.clearWorld();
    for (const m of [this.groundMat, this.plazaMat, this.lawnMat, this.courtMat, this.gardenMat, this.roadMat, this.concrete, this.dark, this.glass, this.fillerMat, this.lampMat, this.plaster, this.frame, this.railGlass]) m.dispose();
    this.facade.dispose(); this.sky.dispose(); this.envTex.dispose();
    this.renderer.dispose();
    el.remove();
  }
}

export { MINE_COLOUR };
