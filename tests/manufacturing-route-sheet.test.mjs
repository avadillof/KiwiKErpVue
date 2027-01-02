import assert from "node:assert/strict";
import test from "node:test";
import { availabilityToday, drawRouteSheet, materialLines, supplyRow } from "../src/services/Informes/manufacturingRouteSheet.ts";

class RecordingCanvas {
  width = 841.89;
  height = 595.28;
  pages = [[]];
  page = 0;
  pageCount() { return this.pages.length; }
  newPage() { this.page = this.pages.push([]) - 1; }
  goToPage(index) { this.page = index; }
  line() {}
  polygon() {}
  textWidth(text, size, bold) { return text.length * size * (bold ? .56 : .52); }
  rect(x, y, width, height) {
    assert.ok(x >= 0 && x + width <= this.width && y >= 0 && y + height <= this.height);
  }
  text(text, x, y, style) {
    assert.ok(y > 0 && y < this.height);
    this.pages[this.page].push({ text, x, y, style });
  }
}

const operation = (sequence, phaseCode, predecessors = []) => ({
  sequence, phaseCode, description: phaseCode, minutes: 8, predecessors,
});

function fixture(operations) {
  const principal = {
    role: "MAIN", stepId: "01", productCode: "PC-PRO-I5-001", productDescription: "Ordenador Kiwi Pro",
    forProductCode: null, quantity: 1, processCode: "DEMO-PC-FINAL", processRevision: "02",
    materialPolicy: "COMPLETE", notes: ["El conjunto de embalaje se despliega en sus componentes."], operations,
  };
  const module = {
    ...principal, role: "CHILD", stepId: "02A", productCode: "SUB-PLACA-I5-001", productDescription: "Módulo de placa",
    forProductCode: principal.productCode, processCode: "DEMO-PC-MODULO", operations: [operation(10, "PRU-POST")],
  };
  return {
    header: {
      ...principal, bomRevision: "01", bomStatus: "ACTIVE", processStatus: "ACTIVE", useStock: true,
    },
    orders: [principal, module],
    steps: [
      { id: "01", kind: "OF_MAIN", title: "Crear la OF", lines: [], after: [] },
      { id: "02A", kind: "OF_CHILD", title: "OF hija", lines: [], after: ["01"] },
      { id: "02B", kind: "RESERVE", title: "Reservar TORRE-MATX-001", lines: ["1 ud de almacén"], after: ["01"] },
      { id: "06", kind: "FINISH_MAIN", title: "Entrada de producto terminado", lines: ["+1 PC-PRO-I5-001"], after: [] },
    ],
    scenario: [], stockColumns: [], stockRows: [], traceability: [], checks: [], warnings: [], blockedByPurchase: false,
  };
}

test("dibuja el paralelo y la unión de montaje antes del abastecimiento", () => {
  const plan = fixture([
    operation(10, "PRE-MAT-PC"), operation(20, "MON-TORRE", [10]),
    operation(30, "MON-MODULO", [10]), operation(40, "CABLEADO-PC", [20, 30]),
  ]);
  plan.orders[0].materialPolicy = "BY_OPERATION";
  plan.orders[0].operations[3].requiredMaterials = ["PSU-650W-80P"];
  const canvas = new RecordingCanvas();
  drawRouteSheet(canvas, plan);
  const first = canvas.pages[0];
  const tower = first.find(({ text }) => text === "20 · MON-TORRE");
  const board = first.find(({ text }) => text === "30 · MON-MODULO");
  const join = first.find(({ text }) => text === "Tras 20 + 30");
  assert.equal(tower.x, board.x);
  assert.ok(tower.y < board.y && join.x > tower.x);
  assert.ok(first.some(({ text, x }) => text === "Material: PSU-650W-80P" && x === join.x));
  assert.ok(first.some(({ text }) => text === "ETAPA 2 · PARALELO"));
  assert.ok(canvas.pages[1].some(({ text }) => text.includes("SUB-PLACA-I5-001")));
  assert.ok(canvas.pages[2].some(({ text }) => text === "TORRE-MATX-001"));
  assert.ok(canvas.pages[2].some(({ text }) => text === "Reservar de almacén"));
});

test("continúa una etapa con muchas tarjetas sin perder ni duplicar fases", () => {
  const plan = fixture(Array.from({ length: 19 }, (_, i) => operation(10 * (i + 1), `FASE-${i + 1}`)));
  const canvas = new RecordingCanvas();
  drawRouteSheet(canvas, plan);
  const labels = canvas.pages.flat().filter(({ text }) => /^\d+ · FASE-\d+$/.test(text));
  assert.equal(labels.length, 19);
  assert.equal(new Set(labels.map(({ text }) => text)).size, 19);
  assert.ok(canvas.pages[1].some(({ text }) => text === "INICIO · CONT."));
});

test("cada ruta dice qué orden de fabricación es y deja sitio para su número", () => {
  const canvas = new RecordingCanvas();
  drawRouteSheet(canvas, fixture([operation(10, "PRE-MAT-PC")]));
  const has = (page, text) => canvas.pages[page].some((item) => item.text === text);
  assert.ok(has(0, "Orden de fabricación 1 de 2 · Principal · PC-PRO-I5-001 ×1"));
  assert.ok(has(0, "Necesita lo que fabrican sus OF hijas: SUB-PLACA-I5-001 ×1."));
  assert.ok(has(1, "Orden de fabricación 2 de 2 · Hija · SUB-PLACA-I5-001 ×1"));
  assert.ok(has(1, "Fabrica un componente para la OF de PC-PRO-I5-001."));
  assert.ok(has(0, "N.º de OF:") && has(1, "N.º de OF:"));
});

test("el material se resume en una fila: cantidad, qué hacer y solo lo que no es rutina", () => {
  assert.deepEqual(supplyRow({ id: "a", kind: "PURCHASE", title: "Comprar CHAPA-ACERO-08", after: [], lines: ["Faltan 3.2 CHAPA-ACERO-08: generar necesidad de compra.", "La fabricación sigue bloqueada hasta la recepción y la reserva."] }),
    { code: "CHAPA-ACERO-08", quantity: "3,2", action: "Comprar", note: "", order: 0 });
  assert.deepEqual(supplyRow({ id: "b", kind: "RESERVE", title: "Reservar RAT-MOU", after: [], lines: ["1 RAT-MOU desde almacén.", "Stock físico: sin cambio.", "Disponible -1; reservado +1.", "Reservar series existentes de RAT-MOU."] }),
    { code: "RAT-MOU", quantity: "1", action: "Reservar de almacén", note: "Reservar series existentes de RAT-MOU.", order: 2 });
  assert.equal(supplyRow({ id: "c", kind: "OF_CHILD", title: "OF hija", after: [], lines: [] }, { productCode: "TORRE", quantity: 2 }).action, "Fabricar en OF hija");
});

test("una orden sin fases se avisa y no vuelve al diagrama antiguo", () => {
  const canvas = new RecordingCanvas();
  drawRouteSheet(canvas, fixture([]));
  const all = canvas.pages.flat().map(({ text }) => text);
  assert.ok(all.includes("Esta orden no tiene fases definidas en su proceso de fabricación."));
  assert.ok(!all.some((text) => text.startsWith("sigue en")));
});

test("la norma de disponibilidad y lo que hay hoy se dicen aparte", () => {
  const materials = [
    { code: "QA-PM-CUERPO", forProductCode: "QA-PORTAMINAS", required: 1, available: 0, missing: 1, action: "MAKE" },
    { code: "QA-PM-PUNTA", forProductCode: "QA-PORTAMINAS", required: 1, available: 1, missing: 0, action: "RESERVE" },
    { code: "DEMO-TUBO-001", forProductCode: "QA-PM-CUERPO", required: 0.1, available: 0, missing: 0.1, action: "PURCHASE", tracking: "LOT" },
  ];
  const now = { complete: false, missing: 2, total: 3, materials };
  assert.equal(availabilityToday(now, "QA-PM-CUERPO").text, "Situación hoy: falta 1 material de 1. Comprar 0,1 DEMO-TUBO-001.");
  assert.match(availabilityToday(now, "QA-PORTAMINAS").text, /falta 1 material de 2\. Fabricar 1 QA-PM-CUERPO/);
  assert.equal(availabilityToday({ ...now, materials: [materials[1]] }).complete, true);
  assert.equal(availabilityToday(null), null, "sin permiso no se dice nada");
  const canvas = new RecordingCanvas();
  const plan = fixture([operation(10, "MON")]);
  plan.materialAvailability = { ...now, materials: materials.map((m) => ({ ...m, forProductCode: m.forProductCode === "QA-PORTAMINAS" ? "PC-PRO-I5-001" : "SUB-PLACA-I5-001" })) };
  drawRouteSheet(canvas, plan, {});
  const all = canvas.pages.flat().map((x) => x.text).join("\n");
  assert.match(all, /Norma: disponibilidad completa/);
  assert.match(all, /Comprar 0,1 DEMO-TUBO-001/);
});

test("cada fase dice qué se prepara y qué gasta", () => {
  assert.deepEqual(materialLines({ deliveredMaterials: ["A", "B"], consumedMaterials: [] }), ["Preparar: A, B"]);
  assert.deepEqual(materialLines({ deliveredMaterials: ["C"], consumedMaterials: ["A", "C"] }), ["Gasta: A, C"]);
  assert.deepEqual(materialLines({ requiredMaterials: ["A"] }), ["Material: A"], "con un Back anterior, como siempre");
});
