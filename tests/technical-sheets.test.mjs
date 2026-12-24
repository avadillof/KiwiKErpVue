import test from "node:test";
import assert from "node:assert/strict";
import { align, allElements, canvasText, continuable, duplicate, fieldGroups, listOf, newElement, removeElements, removePage, setOrientation, sizedImage, starterDesign, wordFields, wordGroups } from "../src/libs/sheets/sheetDesign.ts";

const catalogue = { fields: { "producto.codigo": "Código", "empresa.nombre": "Nombre", "ficha.revision": "Revisión" }, attributes: [{ code: "DIAMETRO", name: "Diámetro", type: "NUMBER", unit: "mm", required: true }] };
const inside = (d) => { const [w, h] = d.orientacion === "vertical" ? [210, 297] : [297, 210]; return allElements(d).every((e) => e.xMm >= 0 && e.yMm >= 0 && e.xMm + e.wMm <= w && e.yMm + e.hMm <= h); };

test("la plantilla inicial cabe en el papel y no repite identificadores", () => {
  const d = starterDesign();
  assert.ok(inside(d));
  assert.equal(new Set(allElements(d).map((e) => e.id)).size, allElements(d).length);
});
test("al girar el papel nada queda fuera y el pie sigue abajo", () => {
  const d = starterDesign();
  setOrientation(d, "horizontal");
  assert.ok(inside(d));
  assert.ok(d.pie.every((e) => e.yMm > 180));
  setOrientation(d, "vertical");
  assert.ok(inside(d));
  assert.ok(d.pie.every((e) => e.yMm > 270));
});
test("alinear con los márgenes, entre varios y repartir; lo bloqueado no se mueve", () => {
  const d = starterDesign(), at = (xMm, wMm) => ({ ...newElement("rect", d, "pagina"), xMm, wMm });
  const one = at(50, 20);
  align([one], "right", d);
  assert.equal(one.xMm, 175);
  const list = [at(0, 10), at(12, 10), at(90, 10)];
  align(list, "distributeX", d);
  assert.deepEqual(list.map((e) => e.xMm), [0, 45, 90]);
  list[1].locked = true;
  align(list, "left", d);
  assert.deepEqual(list.map((e) => e.xMm), [0, 45, 90]);
});
test("una tabla solo continúa otra anterior, y al quitarla se suelta", () => {
  const d = starterDesign(), first = d.paginas[0].elementos.find((e) => e.tipo === "tabla"), second = newElement("tabla", d, "pagina");
  d.paginas.push({ elementos: [second] });
  assert.deepEqual(continuable(d, first.id), []);
  assert.deepEqual(continuable(d, second.id).map((e) => e.id), [first.id]);
  second.continuaDe = first.id;
  assert.equal(duplicate([second], d)[0].continuaDe, undefined);
  removePage(d, 0);
  assert.equal(second.continuaDe, undefined);
  assert.equal(d.paginas.length, 1);
});
test("de un Word se separan los campos que existen de los que no, y no se ofrece el número de página", () => {
  const c = { ...catalogue, fields: { ...catalogue.fields, "ficha.pagina": "Número de página" }, images: { "producto.imagen": "Imagen del producto" } };
  assert.deepEqual(wordFields({ formato: "word", archivo: "x", nombre: "a.docx", tabla: true, campos: ["producto.codigo", "empresa.nombre", "atributo.diametro", "atributo.CPU"], imagenes: ["producto"] }, c),
    { known: ["Código", "Empresa: nombre", "Diámetro", "Tabla de características", "Imagen del producto"], unknown: ["{{atributo.CPU}}"] });
  const values = wordGroups(c).flatMap((g) => g.items.map((i) => i.value));
  assert.ok(values.includes("{{producto.imagen}}") && values.includes("{{caracteristica.valor}}") && !values.includes("{{ficha.pagina}}"));
});
test("el tamaño de una imagen va en el propio campo", () => {
  assert.equal(sizedImage("{{producto.imagen}}", 60, 40), "{{producto.imagen 60x40 mm}}");
  assert.equal(sizedImage("{{producto.imagen}}", 60, null), "{{producto.imagen 60 mm}}");
  assert.equal(sizedImage("{{producto.imagen}}", null, 40), "{{producto.imagen}}");
});
test("lo bloqueado no se elimina", () => {
  const d = starterDesign(), [a, b] = d.cabecera;
  a.locked = true;
  removeElements(d, [a.id, b.id]);
  assert.equal(listOf(d, a.id)?.zone, "cabecera");
  assert.equal(listOf(d, b.id), null);
});
test("los campos se enseñan por su nombre y los que no existen se señalan", () => {
  assert.deepEqual(canvasText("Ø {{atributo.DIAMETRO}} {{atributo.CPU}}", catalogue), [
    { text: "Ø ", field: false, unknown: false }, { text: "Diámetro", field: true, unknown: false }, { text: " ", field: false, unknown: false }, { text: "{{atributo.CPU}}", field: true, unknown: true }]);
  assert.deepEqual(fieldGroups(catalogue).map((g) => [g.label, g.items[0].value]), [["Producto", "{{producto.codigo}}"], ["Características técnicas", "{{atributo.DIAMETRO}}"], ["Empresa", "{{empresa.nombre}}"], ["Documento", "{{ficha.revision}}"]]);
});
