import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { free, LEVEL, obstacles, route, standingPoint, type MapStock, type Obstacle, type PlanCell, type PlanRack, type Point, type WarehousePlan } from "./warehousePlan";

export type SceneMode = "general" | "walk";
export type Move = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";
export type SceneEvents = { hover: (id: number | null, x: number, y: number) => void; select: (id: number) => void; mode: (mode: SceneMode) => void };

/** Colores de la escena; los tres primeros son también los de la leyenda. */
export const BOX = { free: "#9cc10a", part: "#f0a52b", full: "#c2410c" } as const;
export const boxState = (s: Pick<MapStock, "physical" | "reserved">): keyof typeof BOX => (s.reserved <= 0 ? "free" : s.reserved >= s.physical ? "full" : "part");
export const ZONE: Record<string, string> = { STORAGE: "#dfe8c8", RECEIVING: "#cfe3f8", PRODUCTION: "#f8e3c8", QUALITY: "#e6dcf8", SHIPPING: "#c9eedd", QUARANTINE: "#f8d3cd", EXTERNAL: "#dde2ea" };
const INK = "#33401a", EYE = 1.65, FONT = "Inter, system-ui, sans-serif";
const KEYS: Record<string, Move> = { KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right", ArrowLeft: "turnLeft", ArrowRight: "turnRight" };

/** Plano del almacén en 3D. Solo dibuja y mueve la cámara; los datos y los paneles son del componente. */
export class WarehouseScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
  private readonly orbit: OrbitControls;
  private readonly watcher: ResizeObserver;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly held = new Set<Move>();
  private world = new THREE.Group();
  private plan: WarehousePlan | null = null;
  private blocked: Obstacle[] = [];
  private boxes: THREE.InstancedMesh | null = null;
  private boxOwner: MapStock[] = [];
  private targets: THREE.InstancedMesh | null = null;
  /** Etiquetas de las cajas: de lejos no se leen y taparían los colores, así que solo se ven de cerca. */
  private labels = new THREE.Group();
  private marker = new THREE.Group();
  private trail: THREE.Mesh | null = null;
  private mode: SceneMode = "general";
  private yaw = 0;
  private pitch = 0;
  private flight: ((dt: number) => boolean) | null = null;
  private frame = 0;
  private last = 0;
  private dirty = true;
  private fast = false;
  private down: { x: number; y: number; moved: boolean } | null = null;

  constructor(private readonly host: HTMLElement, private readonly events: SceneEvents) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    const canvas = this.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", "Plano del almacén en 3D. En modo recorrer, muévete con las flechas o con W, A, S y D. La lista de la derecha da acceso a las mismas ubicaciones.");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline-color:#6f9c1f;outline-offset:-3px";
    host.appendChild(canvas);
    this.scene.background = new THREE.Color("#eef2e6");
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#c9cfbd", 2.1), this.world, this.marker);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.maxPolarAngle = Math.PI / 2.15;
    this.orbit.minDistance = 4;
    this.orbit.addEventListener("change", this.touch);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onLeave);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("keydown", this.onKey);
    canvas.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("blur", this.release);
    window.addEventListener("blur", this.release);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(host);
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.watcher.disconnect();
    window.removeEventListener("blur", this.release);
    this.orbit.dispose();
    clear(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------------ construir

  load(plan: WarehousePlan, stock: MapStock[]) {
    clear(this.world);
    this.unmark();
    this.flight = null;
    this.plan = plan;
    const byCell = new Map<number, MapStock[]>();
    for (const s of stock) byCell.set(s.locationId, [...(byCell.get(s.locationId) ?? []), s]);
    this.blocked = obstacles(plan, (id) => byCell.get(id)?.length ?? 0);
    this.hall(plan);
    this.shelving(plan.racks);
    this.goods(plan, byCell);
    for (const [i, rack] of plan.racks.entries()) this.signs(rack, plan.cells.filter((c) => c.rack === i));
    this.renderer.shadowMap.needsUpdate = true;
    this.setMode("general", true);
  }

  private hall(plan: WarehousePlan) {
    const { width: w, depth: d } = plan, high = Math.max(4.5, ...plan.racks.map((r) => r.height + 1.6));
    const sun = new THREE.DirectionalLight("#fff8e8", 1.7), reach = Math.hypot(w, d) / 2 + 3;
    sun.position.set(-w * 0.35, 40, d * 0.45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 160 });
    this.world.add(sun);
    const floor = plate(w, d, "#e4e6de");
    floor.receiveShadow = true;
    this.world.add(floor);
    // Paredes que solo se ven por dentro: desde fuera no tapan, y al recorrerlo cierran la nave.
    const wall = new THREE.MeshLambertMaterial({ color: "#f5f6f0", side: THREE.FrontSide });
    for (const [x, z, long, turn] of [[0, -d / 2, w, 0], [0, d / 2, w, Math.PI], [-w / 2, 0, d, Math.PI / 2], [w / 2, 0, d, -Math.PI / 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(long, high), wall);
      m.position.set(x, high / 2, z);
      m.rotation.y = turn;
      this.world.add(m);
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), new THREE.MeshLambertMaterial({ color: "#8ea26a" }));
    door.position.set(plan.door.x, 1.6, d / 2 - 0.02);
    door.rotation.y = Math.PI;
    this.world.add(door);
    const entry = words("Entrada", 3, 0.8, { color: "#6b7657" });
    entry.rotation.x = -Math.PI / 2;
    entry.position.set(plan.door.x, 0.025, plan.door.z + 0.6);
    this.world.add(entry);
    for (const zone of plan.zones) {
      const area = plate(zone.w, zone.d, ZONE[zone.type] ?? ZONE.EXTERNAL);
      area.position.set(zone.x, 0.01, zone.z);
      area.receiveShadow = true;
      const title = words(zone.name, Math.min(zone.w - 0.8, 11), 1.15, { color: INK, left: true });
      title.rotation.x = -Math.PI / 2;
      title.position.set(zone.x - zone.w / 2 + 0.5 + Math.min(zone.w - 0.8, 11) / 2, 0.02, zone.z + zone.d / 2 - 0.85);
      this.world.add(area, title);
    }
  }

  private shelving(racks: PlanRack[]) {
    const posts: number[][] = [], beams: number[][] = [], boards: number[][] = [];
    for (const r of racks) {
      for (let b = 0; b <= r.bays; b++) for (const side of [-1, 1]) posts.push([r.x - r.w / 2 + b * (r.w / r.bays), r.height / 2, r.z + (side * r.d) / 2, 0.09, r.height, 0.09]);
      for (let l = 0; l < r.levels; l++) {
        boards.push([r.x, l * LEVEL + 0.1, r.z, r.w - 0.06, 0.04, r.d]);
        for (const side of [-1, 1]) beams.push([r.x, l * LEVEL + 0.07, r.z + (side * r.d) / 2, r.w, 0.12, 0.06]);
      }
    }
    for (const [list, color] of [[posts, "#3f5160"], [beams, "#7d9e0b"], [boards, "#d9dccf"]] as const) if (list.length) this.world.add(bricks(list, color, true));
  }

  private goods(plan: WarehousePlan, byCell: Map<number, MapStock[]>) {
    const list: number[][] = [], pallets: number[][] = [], cells: number[][] = [];
    this.boxOwner = [];
    this.labels = new THREE.Group();
    this.world.add(this.labels);
    for (const cell of plan.cells) {
      cells.push([cell.x, cell.y + cell.h / 2, cell.z, cell.w, cell.h, cell.d]);
      (byCell.get(cell.id) ?? []).slice(0, cell.slots.length).forEach((s, i) => {
        const p = cell.slots[i];
        list.push([p.x, p.y + p.h / 2, p.z, p.w, p.h, p.d]);
        this.boxOwner.push(s);
        if (cell.rack === null) pallets.push([p.x, 0.08, p.z, 1.05, 0.13, 1]);
      });
    }
    this.boxes = list.length ? bricks(list, "#ffffff", true) : null;
    if (this.boxes) this.world.add(this.boxes);
    this.stickers(list);
    if (pallets.length) this.world.add(bricks(pallets, "#b8925c", true));
    // Cajas invisibles, una por ubicación, para saber cuál se señala.
    this.targets = cells.length ? bricks(cells, "#ffffff", false) : null;
    if (this.targets) { (this.targets.material as THREE.Material).visible = false; this.world.add(this.targets); }
    this.paint(null);
  }

  /**
   * Etiqueta con el código y la cantidad en el frente, detrás y arriba de cada caja. Códigos y cantidades van aparte en láminas compartidas:
   * así se repiten sin gastar memoria aunque haya miles de cajas.
   */
  private stickers(boxes: number[][]) {
    const COLS = 8, ROWS = 16, SIZE = 2048, W = SIZE / COLS, H = SIZE / ROWS, sheets: { canvas: HTMLCanvasElement; at: number[]; uv: number[]; index: number[] }[] = [], place = new Map<string, number>();
    /** Pega un texto en un rectángulo dado por sus esquinas: abajo izquierda, abajo derecha, arriba derecha y arriba izquierda. */
    const paste = (text: string, amount: boolean, corners: number[]) => {
      const key = `${amount ? "n" : "c"}${text}`;
      let n = place.get(key);
      const isNew = n === undefined;
      if (n === undefined) place.set(key, (n = place.size));
      const page = Math.floor(n / (COLS * ROWS)), cell = n % (COLS * ROWS), col = cell % COLS, row = Math.floor(cell / COLS);
      if (!sheets[page]) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SIZE;
        sheets[page] = { canvas, at: [], uv: [], index: [] };
      }
      const sheet = sheets[page], h = amount ? H / 2 : H;
      if (isNew) sticker(sheet.canvas.getContext("2d")!, text, col * W, row * H, W, h, amount);
      const k = sheet.at.length / 3, u1 = col / COLS, u2 = (col + 1) / COLS, v2 = 1 - row / ROWS, v1 = v2 - h / SIZE;
      sheet.at.push(...corners);
      sheet.uv.push(u1, v1, u2, v1, u2, v2, u1, v2);
      sheet.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    boxes.forEach(([x, y, z, w, h, d], i) => {
      const s = this.boxOwner[i], half = w * 0.44, gap = 0.008, front = z + d / 2 + gap, back = z - d / 2 - gap, top = y + h / 2 + gap;
      // El código ocupa los dos tercios de arriba de la etiqueta y la cantidad, el de abajo.
      for (const [text, amount, low, high] of [[s.code, false, -half / 4, (half * 3) / 4], [`Cant. ${s.physical.toLocaleString("es-ES", { maximumFractionDigits: 3 })}`, true, (-half * 3) / 4, -half / 4]] as const) {
        paste(text, amount, [x - half, y + low, front, x + half, y + low, front, x + half, y + high, front, x - half, y + high, front]);
        paste(text, amount, [x + half, y + low, back, x - half, y + low, back, x - half, y + high, back, x + half, y + high, back]);
        paste(text, amount, [x - half, top, z - low, x + half, top, z - low, x + half, top, z - high, x - half, top, z - high]);
      }
    });
    for (const { canvas, at, uv, index } of sheets) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(index);
      this.labels.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture(canvas), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
    }
  }

  /** Rótulo de la estantería en los extremos y el código de cada hueco en su larguero, por las dos caras. */
  private signs(rack: PlanRack, cells: PlanCell[]) {
    for (const side of [-1, 1]) {
      const sign = words(rack.label, 2.6, 0.5, { color: "#ffffff", back: "#4b6207" });
      sign.position.set(rack.x, rack.height + 0.32, rack.z + side * 0.03);
      if (side < 0) sign.rotation.y = Math.PI;
      this.world.add(sign);
    }
    const scale = Math.min(110, 2048 / rack.w), canvas = document.createElement("canvas");
    for (const side of [1, -1]) {
      const c = side > 0 ? canvas : document.createElement("canvas");
      c.width = Math.ceil(rack.w * scale);
      c.height = Math.ceil(rack.levels * 0.16 * scale);
      const g = c.getContext("2d")!;
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (const cell of cells) {
        const x = (side * (cell.x - rack.x) + rack.w / 2) * scale, y = (cell.level + 0.5) * 0.16 * scale, wide = Math.min(cell.w - 0.3, 1.25) * scale;
        g.fillStyle = "#ffffff";
        g.fillRect(x - wide / 2, y - 0.07 * scale, wide, 0.14 * scale);
        g.fillStyle = "#26312a";
        g.font = `600 ${0.115 * scale}px ${FONT}`;
        g.fillText(cell.code, x, y, wide - 6);
      }
      const image = texture(c), material = new THREE.MeshBasicMaterial({ map: image, transparent: true });
      for (let l = 0; l < rack.levels; l++) {
        const geometry = new THREE.PlaneGeometry(rack.w, 0.16), uv = geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (l + (uv.getY(i) > 0.5 ? 0 : 1)) / rack.levels);
        const strip = new THREE.Mesh(geometry, material);
        strip.position.set(rack.x, l * LEVEL + 0.08, rack.z + side * (rack.d / 2 + 0.035));
        if (side < 0) strip.rotation.y = Math.PI;
        this.world.add(strip);
      }
    }
  }

  // ------------------------------------------------------------------ resaltar

  /** Deja en color solo los artículos que se buscan; sin filtro, todos. */
  paint(products: Set<number> | null) {
    if (!this.boxes) return;
    const color = new THREE.Color();
    this.boxOwner.forEach((s, i) => this.boxes!.setColorAt(i, color.set(products && !products.has(s.productId) ? "#d3d6cb" : BOX[boxState(s)])));
    this.boxes.instanceColor!.needsUpdate = true;
    this.dirty = true;
  }

  mark(ids: number[]) {
    this.unmark();
    for (const id of ids) {
      const cell = this.cell(id);
      if (!cell) continue;
      const box = new THREE.BoxGeometry(cell.w + 0.06, cell.h + 0.02, cell.d + 0.14);
      const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#2563eb", transparent: true, opacity: this.mode === "walk" ? 0.05 : 0.16, depthWrite: false }));
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: "#1d4ed8" }));
      for (const m of [fill, edge]) m.position.set(cell.x, cell.y + cell.h / 2, cell.z);
      const top = this.mode === "walk" ? cell.y + cell.h + (cell.rack === null ? 0.7 : 0.25) : cell.rack === null ? 2.4 : this.plan!.racks[cell.rack].height + 1.35;
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 24), new THREE.MeshLambertMaterial({ color: "#2563eb" }));
      pin.rotation.x = Math.PI;
      pin.scale.setScalar(this.mode === "walk" ? 0.45 : 1);
      pin.position.set(cell.x, top, cell.z);
      this.marker.add(fill, edge, pin);
    }
    this.dirty = true;
  }
  private unmark() {
    clear(this.marker);
    if (this.trail) { this.scene.remove(this.trail); this.trail.geometry.dispose(); (this.trail.material as THREE.Material).dispose(); this.trail = null; }
    this.dirty = true;
  }
  private cell(id: number) { return this.plan?.cells.find((c) => c.id === id); }

  // ------------------------------------------------------------------ cámara

  setMode(mode: SceneMode, reset = false) {
    if (!this.plan || (mode === this.mode && !reset)) return;
    this.flight = null;
    this.release();
    this.mode = mode;
    this.orbit.enabled = mode === "general";
    this.camera.fov = mode === "walk" ? 68 : 45;
    this.camera.updateProjectionMatrix();
    if (mode === "walk") {
      this.camera.position.set(this.plan.door.x, EYE, this.plan.door.z);
      this.yaw = 0;
      this.pitch = -0.04;
      this.look();
      this.renderer.domElement.focus({ preventScroll: true });
    } else this.overview();
    this.dirty = true;
    this.events.mode(mode);
  }
  overview() {
    if (!this.plan) return;
    const { width: w, depth: d } = this.plan, tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const far = Math.max((d * 0.54) / tan, (w * 0.56) / tan / this.camera.aspect);
    this.orbit.maxDistance = far * 2;
    // Algo más arriba del centro: abajo está la leyenda.
    this.orbit.target.set(0, 0, d * 0.11);
    this.camera.position.set(-far * 0.14, far * 0.8, far * 0.7);
    this.orbit.update();
  }
  /** En vista general acerca la cámara a la ubicación, sin cambiar el ángulo. */
  focus(id: number) {
    const cell = this.cell(id);
    if (!cell || this.mode !== "general") return;
    const from = this.camera.position.clone(), aim = this.orbit.target.clone(), to = new THREE.Vector3(cell.x, cell.y + cell.h / 2, cell.z);
    const offset = from.clone().sub(aim).setLength(Math.min(from.distanceTo(aim), 16));
    offset.y = Math.max(offset.y, 7);
    offset.z = Math.abs(offset.z) || 6;
    this.fly(0.8, (t) => { this.orbit.target.lerpVectors(aim, to, t); this.camera.position.lerpVectors(from, to.clone().add(offset), t); this.orbit.update(); });
  }
  /** Lleva andando hasta la ubicación, pintando el camino en el suelo. Devuelve los metros o null si no se puede llegar. */
  walkTo(id: number): boolean {
    const cell = this.cell(id);
    if (!cell || !this.plan) return false;
    if (this.mode !== "walk") this.setMode("walk");
    const path = route(this.plan, this.blocked, { x: this.camera.position.x, z: this.camera.position.z }, standingPoint(cell));
    if (!path.length) return false;
    this.mark([id]);
    this.drawTrail(path);
    const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.z - path[i].z)), total = lengths.reduce((a, b) => a + b, 0);
    const end = path[path.length - 1], goalPitch = Math.atan2(cell.y + Math.min(cell.h, LEVEL * 2) / 2 - EYE, end.z - cell.z);
    const arrive = () => { this.camera.position.set(end.x, EYE, end.z); this.yaw = 0; this.pitch = goalPitch; this.look(); };
    if (this.calm) { arrive(); return true; }
    const seconds = Math.min(9, Math.max(1.2, total / 3.2));
    let gone = 0;
    this.flight = (dt) => {
      gone += dt / seconds;
      if (gone < 1) {
        let left = ease(gone) * total, i = 0;
        while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
        const a = path[i], b = path[i + 1], t = lengths[i] ? left / lengths[i] : 1;
        this.camera.position.set(a.x + (b.x - a.x) * t, EYE, a.z + (b.z - a.z) * t);
        if (lengths[i] > 0.05) this.yaw = turn(this.yaw, Math.atan2(a.x - b.x, a.z - b.z), dt * 4);
        this.pitch += (-0.05 - this.pitch) * Math.min(1, dt * 3);
        this.look();
        return false;
      }
      this.camera.position.set(end.x, EYE, end.z);
      this.yaw = turn(this.yaw, 0, dt * 5);
      this.pitch += (goalPitch - this.pitch) * Math.min(1, dt * 5);
      this.look();
      if (Math.abs(this.yaw) > 0.01 || Math.abs(goalPitch - this.pitch) > 0.01) return false;
      arrive();
      return true;
    };
    return true;
  }
  private drawTrail(path: Point[]) {
    const at: number[] = [], index: number[] = [];
    path.slice(1).forEach((b, i) => {
      const a = path[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = ((b.z - a.z) / l) * 0.09, nz = (-(b.x - a.x) / l) * 0.09, n = at.length / 3;
      at.push(a.x + nx, 0.03, a.z + nz, a.x - nx, 0.03, a.z - nz, b.x + nx, 0.03, b.z + nz, b.x - nx, 0.03, b.z - nz);
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    this.trail = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: "#2563eb", side: THREE.DoubleSide }));
    this.scene.add(this.trail);
  }
  private fly(seconds: number, at: (t: number) => void) {
    if (this.calm) { at(1); this.dirty = true; return; }
    let t = 0;
    this.flight = (dt) => { t = Math.min(1, t + dt / seconds); at(ease(t)); return t >= 1; };
  }
  private look() { this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ"); this.dirty = true; }

  press(move: Move, on: boolean) {
    if (this.mode !== "walk") return;
    if (on) { this.flight = null; this.held.add(move); } else this.held.delete(move);
  }
  private step(dt: number) {
    const has = (m: Move) => (this.held.has(m) ? 1 : 0);
    const spin = has("turnLeft") - has("turnRight"), ahead = has("forward") - has("back"), side = has("right") - has("left");
    if (spin) this.yaw += spin * dt * 1.7;
    if (ahead || side) {
      const speed = ((this.fast ? 6 : 3.2) * dt) / Math.hypot(ahead, side), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), p = this.camera.position;
      const dx = (-sin * ahead + cos * side) * speed, dz = (-cos * ahead - sin * side) * speed;
      // Cada eje por separado: al rozar una estantería se resbala por ella en vez de quedarse parado.
      const can = (x: number, z: number) => free(this.plan!, this.blocked, x, z);
      if (can(p.x + dx, p.z)) p.x += dx;
      if (can(p.x, p.z + dz)) p.z += dz;
    }
    this.look();
  }

  // ------------------------------------------------------------------ entrada

  private readonly touch = () => { this.dirty = true; };
  private readonly release = () => { this.held.clear(); this.fast = false; };
  private readonly onKey = (e: KeyboardEvent) => {
    if (this.mode !== "walk" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape") { e.stopPropagation(); this.setMode("general"); return; }
    this.fast = e.shiftKey;
    const move = KEYS[e.code];
    if (!move) return;
    e.preventDefault();
    this.press(move, true);
  };
  private readonly onKeyUp = (e: KeyboardEvent) => { this.fast = e.shiftKey; const move = KEYS[e.code]; if (move) this.press(move, false); };
  private readonly onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, moved: false };
    this.renderer.domElement.focus({ preventScroll: true });
    if (this.mode === "walk") { this.flight = null; this.renderer.domElement.setPointerCapture(e.pointerId); }
    else this.flight = null;
  };
  private readonly onMove = (e: PointerEvent) => {
    if (this.down) {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) this.down.moved = true;
      if (this.mode === "walk" && this.down.moved) {
        this.yaw += e.movementX * 0.0042;
        this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch + e.movementY * 0.0042));
        this.look();
      }
      if (this.down.moved) { this.events.hover(null, 0, 0); return; }
    }
    if (e.pointerType === "touch") return;
    const id = this.pick(e), box = this.host.getBoundingClientRect();
    this.renderer.domElement.style.cursor = id === null ? (this.mode === "walk" ? "grab" : "default") : "pointer";
    this.events.hover(id, e.clientX - box.left, e.clientY - box.top);
  };
  private readonly onUp = (e: PointerEvent) => {
    const click = this.down && !this.down.moved;
    this.down = null;
    if (!click) return;
    const id = this.pick(e);
    if (id !== null) this.events.select(id);
  };
  private readonly onLeave = () => { this.down = null; this.events.hover(null, 0, 0); };
  private pick(e: PointerEvent): number | null {
    if (!this.targets || !this.plan) return null;
    const box = this.host.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera);
    const hit = ray.intersectObject(this.targets)[0];
    return hit?.instanceId === undefined ? null : this.plan.cells[hit.instanceId].id;
  }

  // ------------------------------------------------------------------ pintar

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }
  /** Solo se pinta cuando algo cambia: parado no gasta. */
  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.flight) { if (this.flight(dt)) this.flight = null; this.dirty = true; }
    if (this.held.size && this.plan) this.step(dt);
    if (!this.dirty || !this.host.clientWidth) return;
    this.dirty = false;
    this.labels.visible = this.mode === "walk" || this.camera.position.distanceTo(this.orbit.target) < 26;
    this.renderer.render(this.scene, this.camera);
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);
/** Gira hacia un ángulo por el lado corto. */
function turn(from: number, to: number, amount: number) {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return Math.abs(gap) < 0.005 ? to : from + gap * Math.min(1, amount);
}
function bricks(list: readonly number[][], color: string, solid: boolean) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color }), list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d))));
  mesh.castShadow = mesh.receiveShadow = solid;
  mesh.computeBoundingSphere();
  return mesh;
}
function plate(w: number, d: number, color: string) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
function texture(canvas: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function words(text: string, w: number, h: number, o: { color: string; back?: string; left?: boolean }) {
  const scale = 96, c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  if (o.back) { g.fillStyle = o.back; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 10); g.fill(); }
  let size = h * scale * (o.back ? 0.6 : 0.72);
  g.font = `700 ${size}px ${FONT}`;
  size *= Math.min(1, (c.width * 0.92) / g.measureText(text).width);
  g.font = `700 ${size}px ${FONT}`;
  g.fillStyle = o.color;
  g.textBaseline = "middle";
  g.textAlign = o.left ? "left" : "center";
  g.fillText(text, o.left ? 0 : c.width / 2, c.height / 2);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture(c), transparent: true }));
}
/** Escribe un texto en su hueco de la lámina: el código en negro sobre blanco y la cantidad en blanco sobre oscuro. Un código largo va en dos líneas. */
function sticker(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, amount: boolean) {
  const pad = 9;
  g.fillStyle = amount ? "#26312a" : "#ffffff";
  g.fillRect(x, y, w, h);
  g.font = `700 100px ${FONT}`;
  const fit = (lines: string[]) => Math.min(((h - 2 * pad) / lines.length) * 0.95, ...lines.map((l) => ((w - 2 * pad) / g.measureText(l).width) * 100));
  let lines = [text], size = Math.min(fit(lines), amount ? h * 0.72 : h * 0.5);
  if (!amount) {
    const cuts = [...text].map((c, i) => (/[^\p{L}\p{N}]/u.test(c) ? i + 1 : 0)).filter((i) => i > 0 && i < text.length), middle = text.length / 2;
    const cut = cuts.length ? cuts.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a)) : text.length > 14 ? Math.ceil(middle) : 0;
    const two = [text.slice(0, cut).trim(), text.slice(cut).trim()], bigger = cut ? fit(two) : 0;
    if (bigger > size * 1.15) { lines = two; size = bigger; }
  }
  g.font = `700 ${size}px ${FONT}`;
  g.fillStyle = amount ? "#ffffff" : "#1f2a1c";
  g.textAlign = "center";
  g.textBaseline = "middle";
  lines.forEach((l, i) => g.fillText(l, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.05));
}
function clear(group: THREE.Object3D) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); }
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.DirectionalLight) o.dispose();
  });
  group.clear();
}
