import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { here } from './laboratorio.mjs';

const file = name => resolve(here,'salida',name);
const data = JSON.parse(readFileSync(file('ensamblaje.json'),'utf8'));
const analysis = readFileSync(file('analisis-java.txt'),'utf8');
const decisions = JSON.parse(readFileSync(file('procedencia.json'),'utf8')).decisions;
const escape = value => String(value ?? 'Pendiente').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const codes = new Map(data.properties.map(p => [p.reference, p]));
const measurement = field => field ? escape(field.value) + ' ' + escape(field.unit) : 'Sin dato';
const tree = node => {
  const part = codes.get(node.reference);
  const title = '<b>' + escape(node.reference) + '</b> ' + escape(part?.description)
    + '<span>' + (node.included ? node.quantity + ' por padre · ' + node.total + ' en esta rama' : escape(node.state)) + '</span>';
  const labels = '<small>' + escape(node.id) + ' · ' + escape(node.file) + ' / ' + escape(node.configuration)
    + ' · fila ' + node.source.row + '</small>';
  const children = node.children.map(tree).join('');
  return '<li class="' + (node.included ? '' : 'off') + '">' + (children
    ? '<details open><summary>' + title + labels + '</summary><ul>' + children + '</ul></details>'
    : '<div>' + title + labels + '</div>') + '</li>';
};
const table = (labels,rows) => '<div class="scroll"><table><thead><tr>' + labels.map(l => '<th>' + escape(l) + '</th>').join('')
  + '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(v => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
const branch = ref => data.bom.filter(line => line.component === ref).map(line => line.parent + ' × ' + line.quantity).join(' · ');
const pages = [
  ['01', 'Bastidor de prueba', 'Exportación ficticia normalizada. Las flechas despliegan los subconjuntos. Los elementos grises quedan fuera del cálculo.',
    '<ul class="tree">' + tree(data.tree) + '</ul>'],
  ['02','Cantidades por nivel','Cada soporte corto lleva tres tornillos. Hay dos cortos, uno largo con cuatro y uno directo en el bastidor. El total es 2 × 3 + 4 + 1 = 11.',
    table(['Conjunto','Componente','Por unidad del conjunto','Total en esta rama'],data.bom.map(line => [line.parent,line.component,line.quantity,line.quantity * data.totals[line.parent]]))
    + '<h3>Totales del diseño por referencia</h3>' + table(['Referencia','Apariciones acumuladas','Padres y cantidades locales'], Object.entries(data.totals).map(([ref,total]) => [ref,total,branch(ref) || 'Raíz']))],
  ['03','Configuraciones y propiedades','Una misma pieza tiene dos longitudes. La masa de la variante larga queda pendiente.',
    table(['Referencia','Configuración','Revisión CAD','Material','Longitud','Masa','Volumen'],data.properties.map(p => [p.reference,p.configuration,p.revision,p.material,measurement(p.length),measurement(p.mass),measurement(p.volume)]))],
  ['04','Decisiones de ingeniería','Catálogo de demostración. La ruta, los tiempos y la correspondencia con los artículos son decisiones simuladas.',
    table(['Referencia CAD','Artículo ERP','Ruta del ejemplo'],Object.entries(decisions.links).map(([ref,code]) => [ref,code,decisions.routes.find(route => route.article === code)?.code ?? 'Sin propuesta']))
    + '<p>Quedan pendientes la estrategia real, los controles, el aprovisionamiento y el consumo por fase.</p>'],
  ['05','Validación local de la propuesta','Resultado del analizador Java con datos en memoria. CREATE y REUSE son previsiones. No se ha escrito en el ERP.',
    '<pre>' + escape(analysis) + '</pre>'],
];
const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>CAD-IA-01 · Laboratorio de ingeniería</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1080px;padding:24px;color:#21374a;background:#f5f7f1;font:16px/1.5 system-ui,sans-serif}
header,section{background:white;border:1px solid #dfe7d2;border-radius:12px;padding:clamp(12px,3vw,26px);margin-bottom:18px}
header{border-top:5px solid #9cc10a}h1,h2,h3,p{margin:0 0 .65rem}h1{font-size:clamp(1.55rem,4vw,2.1rem)}h2{font-size:1.22rem}
em{display:inline-block;font:700 13px system-ui;color:#405800;background:#eef5d9;padding:5px 10px;border-radius:5px;margin:0 8px 10px 0}
p,small{color:#4b6170}summary{cursor:pointer}small{display:block;font-size:.81rem}ul{list-style:none;padding-left:1rem;margin:0;border-left:2px solid #dfe8cc}
.tree{padding:0;border:0}li{margin:6px 0;overflow-wrap:anywhere}summary,li>div{padding:.6rem .75rem;border-radius:7px;background:#f4f8e9}
li>div{background:#f7f8fa}li b{margin-right:.5rem}li span{float:right;color:#415709;font-weight:650}li.off>div,li.off span{color:#667180;background:#f2f2f2}
table{width:100%;border-collapse:collapse;font-size:.92rem}th,td{text-align:left;padding:.6rem;border-bottom:1px solid #e7eadd}th{background:#eef5d9;color:#344a0a}.scroll{overflow:auto;margin:.7rem 0 1.2rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
@media(max-width:680px){li span{float:none;display:block}body{padding:8px}ul{padding-left:.6rem}}
@media print{body{padding:0;background:white}section{break-inside:avoid}tr,li>div,summary{break-inside:avoid}}
</style>
<header><em>KiwiKERP · CAD-IA-01</em><em>Simulación local</em><h1>Del ensamblaje a la lista de materiales</h1>
<p>Seis referencias activas · Tres listas · Siete líneas · Una ruta de ejemplo</p>
El laboratorio lee datos exportados. No abre ficheros nativos ni verifica la geometría.</header>
${pages.map(([id,title,description,content]) => '<section><h2><em>' + id + '</em>' + title + '</h2><p>' + description + '</p>' + content + '</section>').join('')}</html>`;
writeFileSync(file('informe.html'), html);
