import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { cardboard, cartons, cladding, concrete, contact, crateShape, deck, dice, forklift, gate, hazard, palletJack, palletShape, plastic, steel, upright, wood } from "./warehouseMaterials";
import { free, LEVEL, obstacles, route, standingPoint, type MapStock, type Obstacle, type PlanCell, type PlanRack, type Point, type WarehousePlan } from "./warehousePlan";

export type SceneMode = "general" | "walk";
export type Move = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";
/** Lo que hay bajo el puntero: una ubicación y, si se señala una de sus cajas, el artículo. */
export type Aim = { locationId: number; stock: MapStock | null };
export type SceneEvents = {
  hover: (pick: Aim | null, x: number, y: number) => void;
  /** Se ha pulsado; `null` si no había nada. */
  select: (pick: Aim | null, x: number, y: number) => void;
  mode: (mode: SceneMode) => void;
  /** La persona ha movido la cámara: lo que esté colgado de un punto de la pantalla deja de señalarlo. */
  moved: () => void;
};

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
  /** Lo que lleva el color de las reservas (cubetas y tapas) y el cartón, que solo se apaga al buscar. */
  private tinted: { mesh: THREE.InstancedMesh; owners: MapStock[]; plain: boolean }[] = [];
  private boxOwner: MapStock[] = [];
  /** Sitio de cada caja, en el mismo orden que `boxOwner`. */
  private boxAt: number[][] = [];
  /** Bandejas: tapan lo que tienen debajo, así que lo que queda detrás no se puede señalar. */
  private shelves: THREE.InstancedMesh | null = null;
  /** Techo, cerchas y lámparas: solo al recorrerlo, porque desde arriba taparían el almacén. */
  private roof = new THREE.Group();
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
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Este mapeo respeta los colores de partida: los de las reservas tienen que parecerse a los de la leyenda.
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    const canvas = this.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", "Plano del almacén en 3D. En modo recorrer, muévete con las flechas o con W, A, S y D. La lista de la derecha da acceso a las mismas ubicaciones.");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline-color:#6f9c1f;outline-offset:-3px";
    host.appendChild(canvas);
    this.scene.background = new THREE.Color("#dfe4d8");
    const light = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = light.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    room.dispose();
    light.dispose();
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#c4c6bc", 1.15), this.world, this.marker);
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
    this.scene.environment?.dispose();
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
    const { width: w, depth: d } = plan, high = Math.max(5.2, ...plan.racks.map((r) => r.height + 2));
    const sun = new THREE.DirectionalLight("#fff4df", 2.1), reach = Math.hypot(w, d) / 2 + 3;
    sun.position.set(-w * 0.3, 40, d * 0.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 160 });
    this.world.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), concrete(w, d));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.world.add(floor);
    // Paredes que solo se ven por dentro: desde fuera no tapan, y al recorrerlo cierran la nave.
    for (const [x, z, long, turn] of [[0, -d / 2, w, 0], [0, d / 2, w, Math.PI], [-w / 2, 0, d, Math.PI / 2], [w / 2, 0, d, -Math.PI / 2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(long, high), cladding(long));
      m.position.set(x, high / 2, z);
      m.rotation.y = turn;
      m.receiveShadow = true;
      this.world.add(m);
    }
    this.entrance(plan);
    this.ceiling(w, d, high);
    const lines = new Map<string, number[][]>();
    for (const zone of plan.zones) {
      const color = ZONE[zone.type] ?? ZONE.EXTERNAL;
      // Pintura de suelo: un velo del color de la zona, que deja ver el hormigón, y su franja alrededor.
      const area = new THREE.Mesh(new THREE.PlaneGeometry(zone.w, zone.d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      area.rotation.x = -Math.PI / 2;
      area.position.set(zone.x, 0.006, zone.z);
      area.receiveShadow = true;
      const band = 0.12, list = lines.get(color) ?? [];
      for (const side of [-1, 1]) list.push([zone.x, 0.008, zone.z + side * (zone.d / 2 - band / 2), zone.w, 0.012, band], [zone.x + side * (zone.w / 2 - band / 2), 0.008, zone.z, band, 0.012, zone.d]);
      lines.set(color, list);
      const title = words(zone.name, Math.min(zone.w - 0.8, 11), 1.15, { color: INK, left: true });
      title.rotation.x = -Math.PI / 2;
      title.position.set(zone.x - zone.w / 2 + 0.5 + Math.min(zone.w - 0.8, 11) / 2, 0.02, zone.z + zone.d / 2 - 0.85);
      this.world.add(area, title);
    }
    for (const [color, list] of lines) this.world.add(bricks(list, steel("#" + new THREE.Color(color).offsetHSL(0, 0.18, -0.24).getHexString(), 0.6, 0), true));
  }

  /** Portón, bolardos, pasillo peatonal y máquinas. Lo que ocupa suelo cuenta como obstáculo al andar. */
  private entrance(plan: WarehousePlan) {
    const { width: w, depth: d, door } = plan, z = d / 2;
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.4), gate());
    leaf.position.set(door.x, 1.7, z - 0.03);
    leaf.rotation.y = Math.PI;
    this.world.add(leaf, bricks([[door.x - 2.1, 1.75, z - 0.08, 0.2, 3.5, 0.16], [door.x + 2.1, 1.75, z - 0.08, 0.2, 3.5, 0.16], [door.x, 3.55, z - 0.08, 4.4, 0.24, 0.16]], steel("#4a5247"), true));
    const posts = [-2.5, 2.5].map((x) => [door.x + x, 0.5, z - 0.45, 0.17, 1, 0.17]);
    this.world.add(bricks(posts, hazard(), true, new THREE.CylinderGeometry(0.5, 0.5, 1, 20)));
    this.blocked.push(...posts.map(([x, , pz]) => ({ x1: x - 0.1, x2: x + 0.1, z1: pz - 0.1, z2: pz + 0.1 })));
    const entry = words("Entrada", 3, 0.8, { color: "#4f5a3c" });
    entry.rotation.x = -Math.PI / 2;
    entry.position.set(door.x, 0.02, door.z + 0.6);
    this.world.add(entry);
    // Las máquinas, aparcadas junto a la pared de la entrada si caben.
    const park = (machine: THREE.Group, x: number, long: number, wide: number) => {
      if (Math.abs(x) + long / 2 > w / 2 - 0.5) { clear(machine); return; }
      machine.position.set(x, 0, z - 0.4 - wide / 2);
      machine.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.world.add(machine, this.shade([[x, 0, machine.position.z, long * 0.95, 0, wide * 1.15]]));
      this.blocked.push({ x1: x - long / 2, x2: x + long / 2, z1: machine.position.z - wide / 2, z2: machine.position.z + wide / 2 });
    };
    park(forklift(), door.x + 5.2, 3.2, 1.2);
    park(palletJack(), door.x - 4.6, 1.7, 0.6);
  }

  private ceiling(w: number, d: number, high: number) {
    this.roof = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: "#d3d7d0", roughness: 0.8, emissive: "#d3d7d0", emissiveIntensity: 0.22 }));
    cover.rotation.x = Math.PI / 2;
    cover.position.y = high;
    this.roof.add(cover);
    const bars: number[][] = [], lamps: number[][] = [], hoods: number[][] = [], lights: number[][] = [];
    const frames = Math.max(2, Math.round(d / 6)), rows = Math.max(1, Math.round(w / 7));
    for (let i = 0; i <= frames; i++) {
      const z = -d / 2 + 0.2 + (i * (d - 0.4)) / frames;
      bars.push([0, high - 0.12, z, w, 0.14, 0.16], [0, high - 0.72, z, w, 0.1, 0.12]);
      for (let x = -w / 2 + 0.6; x < w / 2; x += 1.2) bars.push([x, high - 0.42, z, 0.06, 0.56, 0.06]);
      if (i === frames) break;
      const between = z + (d - 0.4) / frames / 2;
      lights.push([0, high - 0.02, between, w * 0.86, 0.02, 0.9]);
      for (let k = 0; k < rows; k++) { const x = -w / 2 + ((k + 0.5) * w) / rows; hoods.push([x, high - 0.86, between, 0.7, 0.3, 0.7]); lamps.push([x, high - 1.02, between, 0.6, 0.03, 0.6]); }
    }
    const glow = (color: string, strength: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strength });
    this.roof.add(bricks(bars, steel("#8d958f", 0.5, 0.4), false), bricks(lights, glow("#eaf4ff", 1.1), false), bricks(hoods, steel("#3a4144", 0.4, 0.6), false, new THREE.CylinderGeometry(0.2, 0.5, 1, 24, 1, true)), bricks(lamps, glow("#fff6df", 1.6), false, new THREE.CylinderGeometry(0.5, 0.5, 1, 24)));
    this.world.add(this.roof);
  }

  /** Oscurece el suelo bajo lo que se apoya en él. */
  private shade(list: number[][]) {
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    return bricks(list.map(([x, , z, w, , d]) => [x, 0.016, z, w * 1.12, 1, d * 1.25]), contact(), false, flat);
  }

  private shelving(racks: PlanRack[]) {
    this.shelves = null;
    if (!racks.length) return;
    const posts: number[][] = [], feet: number[][] = [], beams: number[][] = [], boards: number[][] = [], guards: number[][] = [], ties: { at: number[]; tilt: number }[] = [];
    for (const r of racks) {
      for (let b = 0; b <= r.bays; b++) {
        const x = r.x - r.w / 2 + b * (r.w / r.bays);
        for (const side of [-1, 1]) {
          const z = r.z + (side * r.d) / 2;
          posts.push([x, r.height / 2, z, 0.09, r.height, 0.08]);
          feet.push([x, 0.012, z, 0.18, 0.024, 0.16]);
          if (b === 0 || b === r.bays) guards.push([x + (b === 0 ? -0.09 : 0.09), 0.22, z, 0.05, 0.44, 0.2]);
        }
        // Celosía entre los dos puntales de cada bastidor.
        const step = 0.62, long = Math.hypot(r.d, step);
        for (let y = 0.25, k = 0; y + step < r.height; y += step, k++) ties.push({ at: [x, y + step / 2, r.z, 0.03, 0.03, long], tilt: (k % 2 ? 1 : -1) * Math.atan2(step, r.d) });
      }
      for (let l = 0; l < r.levels; l++) {
        for (let b = 0; b < r.bays; b++) boards.push([r.x - r.w / 2 + ((b + 0.5) * r.w) / r.bays, l * LEVEL + 0.1, r.z, r.w / r.bays - 0.02, 0.035, r.d - 0.04]);
        for (const side of [-1, 1]) beams.push([r.x, l * LEVEL + 0.07, r.z + (side * r.d) / 2, r.w, 0.12, 0.055]);
      }
    }
    const lattice = bricks(ties.map((t) => t.at), steel("#9aa3a3", 0.45, 0.6), true), m = new THREE.Matrix4(), q = new THREE.Quaternion(), axis = new THREE.Vector3(1, 0, 0);
    ties.forEach(({ at: [x, y, z, w, h, d], tilt }, i) => lattice.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(axis, tilt), new THREE.Vector3(w, h, d))));
    this.shelves = bricks(boards, deck(), true);
    this.world.add(lattice, this.shelves, bricks(posts, upright(), true), bricks(feet, steel("#6d7574", 0.5, 0.6), true), bricks(beams, steel("#e2791c", 0.42, 0.2), true), bricks(guards, hazard(), true), this.shade(racks.map((r) => [r.x, 0, r.z, r.w, 0, r.d])));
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
    this.boxAt = list;
    this.load3d(list, plan);
    this.stickers(list);
    if (pallets.length) this.world.add(bricks(pallets, wood(), true, palletShape()), this.shade(pallets));
    // Cajas invisibles, una por ubicación, para saber cuál se señala.
    this.targets = cells.length ? bricks(cells, new THREE.MeshBasicMaterial(), false) : null;
    if (this.targets) { (this.targets.material as THREE.Material).visible = false; this.world.add(this.targets); }
    this.paint(null);
  }

  /**
   * El género. En estantería se alternan cubetas de plástico y cajas de cartón con tapa; en el suelo, bultos de cartón con una cubierta. El color de las
   * reservas lo llevan la cubeta entera, la tapa o la cubierta, que son lo que se ve desde arriba.
   */
  private load3d(list: number[][], plan: WarehousePlan) {
    const onFloor = new Set(plan.cells.filter((c) => c.rack === null).map((c) => c.id));
    const kinds = { crate: [], carton: [], lid: [], bulk: [], cover: [] } as Record<"crate" | "carton" | "lid" | "bulk" | "cover", { at: number[]; owner: MapStock }[]>;
    list.forEach(([x, y, z, w, h, d], i) => {
      const owner = this.boxOwner[i], low = y - h / 2;
      if (onFloor.has(owner.locationId)) {
        kinds.bulk.push({ at: [x, low + h * 0.44, z, w, h * 0.88, d], owner });
        kinds.cover.push({ at: [x, low + h * 0.93, z, w * 1.02, h * 0.14, d * 1.02], owner });
      } else if (owner.productId % 2) kinds.crate.push({ at: [x, y, z, w, h, d], owner });
      else {
        const top = Math.min(0.1, h * 0.22);
        kinds.carton.push({ at: [x, low + (h - top / 2) / 2, z, w * 0.98, h - top / 2, d * 0.98], owner });
        kinds.lid.push({ at: [x, low + h - top / 2, z, w, top, d], owner });
      }
    });
    this.tinted = [];
    const put = (items: { at: number[]; owner: MapStock }[], material: () => THREE.Material, plain: boolean, shape?: () => THREE.BufferGeometry) => {
      if (!items.length) return;
      const mesh = bricks(items.map((k) => k.at), material(), true, shape?.());
      this.world.add(mesh);
      this.tinted.push({ mesh, owners: items.map((k) => k.owner), plain });
    };
    put(kinds.crate, plastic, false, crateShape);
    put(kinds.carton, cardboard, true);
    put(kinds.lid, () => steel("#ffffff", 0.55, 0), false);
    put(kinds.bulk, cartons, true);
    put(kinds.cover, () => steel("#ffffff", 0.5, 0), false);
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
      this.labels.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture(canvas), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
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
      const image = texture(c), material = new THREE.MeshBasicMaterial({ map: image, transparent: true, toneMapped: false });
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
    const color = new THREE.Color();
    for (const { mesh, owners, plain } of this.tinted) {
      const random = dice(owners.length);
      owners.forEach((s, i) => {
        const shadeOf = 0.88 + random() * 0.12, off = products && !products.has(s.productId);
        mesh.setColorAt(i, plain ? color.set("#ffffff").multiplyScalar(off ? 1.25 : shadeOf) : color.set(off ? "#c9ccc2" : BOX[boxState(s)]));
      });
      mesh.instanceColor!.needsUpdate = true;
    }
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
  /** Recuadra una sola caja, para saber de cuál es el detalle que se está viendo. */
  markBox(stock: MapStock) {
    this.unmark();
    const at = this.boxAt[this.boxOwner.indexOf(stock)];
    if (!at) return;
    const [x, y, z, w, h, d] = at, edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.05, h + 0.05, d + 0.05)), new THREE.LineBasicMaterial({ color: "#1d4ed8" }));
    const glow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, d + 0.04), new THREE.MeshBasicMaterial({ color: "#2563eb", transparent: true, opacity: 0.18, depthWrite: false }));
    for (const m of [edge, glow]) m.position.set(x, y, z);
    this.marker.add(glow, edge);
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
    this.events.moved();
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

  private readonly touch = () => { this.dirty = true; this.events.moved(); };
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
        this.events.moved();
      }
      if (this.down.moved) { this.events.hover(null, 0, 0); return; }
    }
    if (e.pointerType === "touch") return;
    const pick = this.pick(e), box = this.host.getBoundingClientRect();
    this.renderer.domElement.style.cursor = pick === null ? (this.mode === "walk" ? "grab" : "default") : "pointer";
    this.events.hover(pick, e.clientX - box.left, e.clientY - box.top);
  };
  private readonly onUp = (e: PointerEvent) => {
    const click = this.down && !this.down.moved;
    this.down = null;
    if (!click) return;
    const box = this.host.getBoundingClientRect();
    this.events.select(this.pick(e), e.clientX - box.left, e.clientY - box.top);
  };
  private readonly onLeave = () => { this.down = null; this.events.hover(null, 0, 0); };
  private pick(e: PointerEvent): Aim | null {
    if (!this.targets || !this.plan) return null;
    const box = this.host.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera);
    // La caja que se ve manda sobre el hueco: un hueco vacío delante no debe tapar la caja que se está pulsando detrás.
    let near = this.shelves ? (ray.intersectObject(this.shelves)[0]?.distance ?? Infinity) : Infinity, stock: MapStock | null = null;
    for (const { mesh, owners } of this.tinted) {
      const hit = ray.intersectObject(mesh)[0];
      if (hit?.instanceId !== undefined && hit.distance < near) { near = hit.distance; stock = owners[hit.instanceId]; }
    }
    if (stock) return { locationId: stock.locationId, stock };
    const hit = ray.intersectObject(this.targets)[0];
    return hit?.instanceId === undefined ? null : { locationId: this.plan.cells[hit.instanceId].id, stock: null };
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
    this.roof.visible = this.mode === "walk";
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
/** Muchas piezas iguales de una vez. Cada una es [x, y, z, ancho, alto, fondo] sobre una forma de lado 1. */
function bricks(list: readonly number[][], material: THREE.Material, solid: boolean, shape: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1)) {
  const mesh = new THREE.InstancedMesh(shape, material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d))));
  mesh.castShadow = mesh.receiveShadow = solid;
  mesh.computeBoundingSphere();
  return mesh;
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
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, toneMapped: false }));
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
    for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) { (x as THREE.MeshStandardMaterial).map?.dispose(); (x as THREE.MeshStandardMaterial).roughnessMap?.dispose(); x.dispose(); }
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.DirectionalLight) o.dispose();
  });
  group.clear();
}
