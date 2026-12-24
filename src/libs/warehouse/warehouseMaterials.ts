import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Texturas dibujadas por código y piezas del almacén (palé, cubeta, carretilla…). No se descarga ninguna imagen. */

/** Azar repetible: el almacén tiene que salir igual cada vez que se abre. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function draw(w: number, h: number, paint: (g: CanvasRenderingContext2D, random: () => number) => void, o: { color?: boolean; repeat?: boolean } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!, dice(w * 31 + h));
  const t = new THREE.CanvasTexture(c);
  if (o.color !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** Manchas suaves que casan en los bordes, para que la textura se repita sin costuras. */
function blotches(g: CanvasRenderingContext2D, random: () => number, size: number, count: number, radius: number, tone: (r: number) => string) {
  for (let i = 0; i < count; i++) {
    const x = random() * size, y = random() * size, r = radius * (0.4 + random()), fill = tone(random());
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx + r < 0 || x + dx - r > size || y + dy + r < 0 || y + dy - r > size) continue;
      const soft = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      soft.addColorStop(0, fill);
      soft.addColorStop(1, fill.replace(/[\d.]+\)$/, "0)"));
      g.fillStyle = soft;
      g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
}
function specks(g: CanvasRenderingContext2D, random: () => number, w: number, h: number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) { g.fillStyle = `rgba(${random() < 0.5 ? "0,0,0" : "255,255,255"},${alpha * random()})`; g.fillRect(random() * w, random() * h, 1 + random() * 1.5, 1 + random() * 1.5); }
}

/** Hormigón pulido, con juntas cada 6 m: una repetición son 6 × 6 m. */
export function concrete(w: number, d: number) {
  const S = 1024;
  const map = draw(S, S, (g, r) => {
    g.fillStyle = "#a6a8a3";
    g.fillRect(0, 0, S, S);
    blotches(g, r, S, 70, 170, (x) => (x < 0.5 ? "rgba(84,88,84,0.05)" : "rgba(236,237,230,0.06)"));
    blotches(g, r, S, 26, 34, () => "rgba(60,62,58,0.05)");
    specks(g, r, S, S, 9000, 0.1);
    // Rodadas de carretilla.
    g.lineCap = "round";
    for (let i = 0; i < 7; i++) { const y = r() * S, bend = (r() - 0.5) * 90; for (const gap of [0, 26]) { g.strokeStyle = "rgba(40,42,40,0.07)"; g.lineWidth = 9; g.beginPath(); g.moveTo(r() * S * 0.3, y + gap); g.quadraticCurveTo(S / 2, y + bend + gap, S * (0.6 + r() * 0.3), y + gap); g.stroke(); } }
    g.fillStyle = "rgba(70,73,69,0.55)";
    g.fillRect(0, 0, S, 3);
    g.fillRect(0, 0, 3, S);
  });
  const shine = draw(512, 512, (g, r) => { g.fillStyle = "#8c8c8c"; g.fillRect(0, 0, 512, 512); blotches(g, r, 512, 50, 90, (x) => (x < 0.5 ? "rgba(40,40,40,0.28)" : "rgba(215,215,215,0.28)")); }, { color: false });
  for (const t of [map, shine]) t.repeat.set(w / 6, d / 6);
  return new THREE.MeshStandardMaterial({ map, roughnessMap: shine, roughness: 0.85, metalness: 0, envMapIntensity: 0.75 });
}

/** Panel metálico de nave, con sus pliegues verticales. Una repetición es 1 m de ancho y toda la altura. */
export function cladding(length: number) {
  const map = draw(128, 512, (g) => {
    g.fillStyle = "#e9ebe6";
    g.fillRect(0, 0, 128, 512);
    for (const x of [0, 32, 64, 96]) { const fold = g.createLinearGradient(x, 0, x + 32, 0); fold.addColorStop(0, "rgba(90,96,90,0.38)"); fold.addColorStop(0.12, "rgba(255,255,255,0.5)"); fold.addColorStop(0.3, "rgba(255,255,255,0)"); fold.addColorStop(0.85, "rgba(110,116,108,0.12)"); fold.addColorStop(1, "rgba(80,86,80,0.3)"); g.fillStyle = fold; g.fillRect(x, 0, 32, 512); }
    // Zócalo de hormigón y franja corporativa.
    g.fillStyle = "#a5a8a1";
    g.fillRect(0, 424, 128, 88);
    g.fillStyle = "#7f837b";
    g.fillRect(0, 424, 128, 4);
    g.fillStyle = "#8fb312";
    g.fillRect(0, 396, 128, 16);
  });
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(length, 1);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.15, side: THREE.FrontSide });
}

const cardboardMap = () => draw(256, 256, (g, r) => {
  g.fillStyle = "#c39a68";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 128; i++) { g.fillStyle = `rgba(110,74,36,${0.03 + r() * 0.05})`; g.fillRect(0, i * 2, 256, 1); }
  specks(g, r, 256, 256, 1500, 0.09);
  // Precinto y aristas gastadas.
  g.fillStyle = "rgba(226,200,150,0.75)";
  g.fillRect(114, 0, 28, 256);
  g.strokeStyle = "rgba(92,60,28,0.5)";
  g.lineWidth = 5;
  g.strokeRect(1, 1, 254, 254);
});
export const cardboard = () => new THREE.MeshStandardMaterial({ map: cardboardMap(), roughness: 0.92 });
/** Bulto de un palé: varias cajas juntas, con sus uniones. */
export const cartons = () => new THREE.MeshStandardMaterial({ roughness: 0.92, map: draw(512, 512, (g, r) => {
  for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
    const x = col * 256, y = row * 256, tone = 184 + r() * 18;
    g.fillStyle = `rgb(${tone},${tone * 0.79},${tone * 0.53})`;
    g.fillRect(x, y, 256, 256);
    for (let i = 0; i < 64; i++) { g.fillStyle = `rgba(110,74,36,${r() * 0.06})`; g.fillRect(x, y + i * 4, 256, 2); }
    g.fillStyle = "rgba(226,200,150,0.7)";
    g.fillRect(x + 112, y, 32, 256);
    g.strokeStyle = "rgba(70,44,18,0.75)";
    g.lineWidth = 7;
    g.strokeRect(x, y, 256, 256);
  }
  specks(g, r, 512, 512, 3500, 0.08);
}) });
/** Plástico en gris claro: el color de cada pieza lo multiplica. */
export const plastic = () => new THREE.MeshStandardMaterial({ roughness: 0.48, map: draw(128, 128, (g) => {
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) { const rib = g.createLinearGradient(x, 0, x + 16, 0); rib.addColorStop(0, "rgba(0,0,0,0.26)"); rib.addColorStop(0.35, "rgba(0,0,0,0)"); rib.addColorStop(1, "rgba(0,0,0,0.05)"); g.fillStyle = rib; g.fillRect(x, 0, 16, 128); }
}) });
export const wood = () => new THREE.MeshStandardMaterial({ roughness: 0.88, map: draw(256, 128, (g, r) => {
  g.fillStyle = "#c8a472";
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(104,70,34,${0.05 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 1.6; const y = r() * 128; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + r() * 8 - 4, 170, y + r() * 8 - 4, 256, y); g.stroke(); }
}) });
/** Puntal de estantería: chapa lacada con sus ranuras. Una repetición son 20 cm. */
export function upright() {
  const map = draw(64, 128, (g) => {
    g.fillStyle = "#2f4f73";
    g.fillRect(0, 0, 64, 128);
    g.fillStyle = "rgba(255,255,255,0.14)";
    g.fillRect(4, 0, 6, 128);
    g.fillStyle = "#101a26";
    for (const x of [20, 38]) for (const y of [14, 78]) { g.beginPath(); g.roundRect(x, y, 7, 34, 3); g.fill(); }
  });
  map.repeat.set(1, 10);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.35 });
}
export const steel = (color: string, rough = 0.42, metal = 0.35) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
/** Bandeja galvanizada con perforaciones, para un tramo de estantería. */
export function deck() {
  const map = draw(128, 128, (g, r) => { g.fillStyle = "#c9cdca"; g.fillRect(0, 0, 128, 128); specks(g, r, 128, 128, 900, 0.12); g.fillStyle = "rgba(40,46,44,0.6)"; for (let x = 16; x < 128; x += 32) for (let y = 16; y < 128; y += 32) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } });
  map.repeat.set(8, 4);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.3 });
}
export const hazard = () => new THREE.MeshStandardMaterial({ roughness: 0.6, map: draw(128, 128, (g) => { g.fillStyle = "#f2bd12"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#1d1f1e"; for (let i = -128; i < 256; i += 64) { g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 32, 128); g.lineTo(i + 160, 0); g.lineTo(i + 128, 0); g.fill(); } }) });
/** Portón seccional con sus paneles y ventanas. */
export const gate = () => new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.25, map: draw(512, 512, (g) => {
  g.fillStyle = "#8b9a6d";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6; i++) { const y = (i * 512) / 6, soft = g.createLinearGradient(0, y, 0, y + 85); soft.addColorStop(0, "rgba(255,255,255,0.28)"); soft.addColorStop(0.2, "rgba(255,255,255,0)"); soft.addColorStop(0.94, "rgba(0,0,0,0.08)"); soft.addColorStop(1, "rgba(0,0,0,0.5)"); g.fillStyle = soft; g.fillRect(0, y, 512, 86); }
  for (let i = 0; i < 4; i++) { g.fillStyle = "#3d4635"; g.beginPath(); g.roundRect(34 + i * 116, 186, 96, 54, 8); g.fill(); g.fillStyle = "#d9eaf2"; g.beginPath(); g.roundRect(40 + i * 116, 192, 84, 42, 5); g.fill(); }
}, { repeat: false }) });
/** Sombra de apoyo: oscurece el suelo justo debajo de lo que se apoya en él. */
export const contact = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: draw(128, 128, (g) => {
  const image = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const edge = Math.min(x, y, 127 - x, 127 - y) / 22; image.data[(y * 128 + x) * 4 + 3] = 118 * Math.min(1, edge) ** 1.5; }
  g.putImageData(image, 0, 0);
}, { repeat: false }) });

// ---------------------------------------------------------------------------------------------- piezas

const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const join = (parts: THREE.BufferGeometry[]) => { const out = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!; for (const p of parts) p.dispose(); return out; };

/** Palé europeo dentro de un cubo de lado 1: tablas arriba, tacos y patines. */
export function palletShape() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) parts.push(box(0, 0.42, -0.41 + i * 0.205, 1, 0.16, 0.17));
  for (const x of [-0.42, 0, 0.42]) { parts.push(box(x, 0.26, 0, 0.13, 0.16, 1)); for (const z of [-0.42, 0, 0.42]) parts.push(box(x, -0.07, z, 0.14, 0.5, 0.13)); parts.push(box(x, -0.41, 0, 0.12, 0.17, 1)); }
  return join(parts);
}
/** Cubeta de plástico con tapa, en un cubo de lado 1. */
export function crateShape() {
  const body = new THREE.BoxGeometry(0.95, 0.86, 0.95), at = body.attributes.position;
  for (let i = 0; i < at.count; i++) if (at.getY(i) < 0) { at.setX(i, at.getX(i) * 0.93); at.setZ(i, at.getZ(i) * 0.93); }
  body.computeVertexNormals();
  return join([body.translate(0, -0.07, 0), box(0, 0.4, 0, 1, 0.09, 1), box(0, 0.47, 0, 0.93, 0.06, 0.93)]);
}

/** Carretilla elevadora mirando hacia +z, de unos 2,9 m con las horquillas. */
export function forklift() {
  const group = new THREE.Group();
  const add = (material: THREE.Material, parts: THREE.BufferGeometry[]) => { const m = new THREE.Mesh(join(parts), material); m.castShadow = m.receiveShadow = true; group.add(m); };
  const wheel = (x: number, z: number, r: number) => new THREE.CylinderGeometry(r, r, 0.2, 28).rotateZ(Math.PI / 2).translate(x, r, z);
  const hub = (x: number, z: number, r: number) => new THREE.CylinderGeometry(r, r, 0.215, 20).rotateZ(Math.PI / 2).translate(x, r * 2, z);
  // Contrapeso redondeado por detrás.
  const weight = new THREE.CylinderGeometry(0.55, 0.55, 0.62, 28, 1, false, Math.PI / 2, Math.PI).scale(1, 1, 0.62).translate(0, 0.62, -0.72);
  add(steel("#9cc10a", 0.35, 0.15), [weight, box(0, 0.55, -0.2, 1.1, 0.48, 1.06), box(0, 0.95, -0.55, 0.92, 0.2, 0.5), box(0, 0.78, 0.42, 1.02, 0.5, 0.12)]);
  add(steel("#23282a", 0.6, 0.2), [box(0, 0.32, -0.1, 0.94, 0.2, 1.5), box(0, 1.1, -0.42, 0.52, 0.12, 0.5), box(0, 1.38, -0.66, 0.5, 0.52, 0.11).rotateX(0), new THREE.CylinderGeometry(0.025, 0.025, 0.55, 10).rotateX(-0.5).translate(0, 1.2, 0.26), new THREE.TorusGeometry(0.17, 0.022, 10, 28).rotateX(1.07).translate(0, 1.42, 0.12)]);
  // Pórtico y mástil.
  const frame: THREE.BufferGeometry[] = [];
  for (const x of [-0.47, 0.47]) { frame.push(new THREE.BoxGeometry(0.06, 1.3, 0.06).rotateX(0.1).translate(x, 1.5, 0.36), box(x, 1.55, -0.72, 0.06, 1.25, 0.06), box(x, 2.17, -0.2, 0.06, 0.06, 1.1)); }
  for (let i = 0; i < 6; i++) frame.push(box(0, 2.17, -0.7 + i * 0.2, 0.94, 0.04, 0.05));
  for (const x of [-0.34, 0.34]) frame.push(box(x, 1.2, 0.62, 0.09, 2.2, 0.13));
  for (const y of [0.35, 1.25, 2.26]) frame.push(box(0, y, 0.6, 0.72, 0.09, 0.09));
  add(steel("#2d3336", 0.45, 0.5), frame);
  add(steel("#6d7476", 0.35, 0.8), [box(0, 0.34, 0.74, 0.86, 0.1, 0.06), box(0, 0.66, 0.74, 0.86, 0.1, 0.06), ...[-0.24, 0.24].flatMap((x) => [box(x, 0.42, 0.8, 0.12, 0.62, 0.05), box(x, 0.12, 1.34, 0.12, 0.045, 1.08)]), new THREE.CylinderGeometry(0.045, 0.045, 1.7, 14).translate(0, 1.15, 0.6)]);
  add(steel("#141617", 0.9, 0), [wheel(-0.5, 0.42, 0.31), wheel(0.5, 0.42, 0.31), wheel(-0.46, -0.72, 0.25), wheel(0.46, -0.72, 0.25)]);
  add(steel("#d6d9d2", 0.4, 0.4), [hub(-0.5, 0.42, 0.155), hub(0.5, 0.42, 0.155), hub(-0.46, -0.72, 0.125), hub(0.46, -0.72, 0.125)]);
  const lamp = new THREE.Mesh(join([new THREE.CylinderGeometry(0.06, 0.07, 0.12, 16).translate(0.32, 2.26, -0.66)]), new THREE.MeshStandardMaterial({ color: "#ff9a1f", emissive: "#ff7a00", emissiveIntensity: 0.9 }));
  group.add(lamp);
  return group;
}

/** Transpaleta manual mirando hacia +z. */
export function palletJack() {
  const group = new THREE.Group();
  const add = (material: THREE.Material, parts: THREE.BufferGeometry[]) => { const m = new THREE.Mesh(join(parts), material); m.castShadow = m.receiveShadow = true; group.add(m); };
  add(steel("#e0a100", 0.4, 0.3), [box(-0.19, 0.1, 0.45, 0.16, 0.06, 1.1), box(0.19, 0.1, 0.45, 0.16, 0.06, 1.1), box(0, 0.25, -0.14, 0.54, 0.34, 0.12)]);
  add(steel("#262b2d", 0.55, 0.3), [new THREE.CylinderGeometry(0.02, 0.02, 1.05, 12).rotateX(-0.28).translate(0, 0.85, -0.36), new THREE.TorusGeometry(0.13, 0.018, 10, 24).scale(1.3, 1, 1).rotateX(-0.28).translate(0, 1.42, -0.52), new THREE.CylinderGeometry(0.1, 0.1, 0.16, 20).rotateZ(Math.PI / 2).translate(0, 0.1, -0.24), ...[-0.19, 0.19].map((x) => new THREE.CylinderGeometry(0.04, 0.04, 0.1, 14).rotateZ(Math.PI / 2).translate(x, 0.04, 0.88))]);
  return group;
}
