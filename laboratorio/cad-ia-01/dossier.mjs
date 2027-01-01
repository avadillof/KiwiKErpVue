import { readFileSync, writeFileSync } from 'node:fs';
import { here } from './laboratorio.mjs';
import { join } from 'node:path';

// Publicación offline de los documentos controlados del laboratorio. No procesa texto del cliente.
const read = file => readFileSync(join(here, file), 'utf8');
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const files = [
  ['inicio','Resultado', 'README.md'], ['arquitectura','Alternativas y costes','ARQUITECTURA.md'],
  ['pasos','Asistente','ASISTENTE.md'], ['envio','Archivos necesarios','ENTREGA-SOLIDWORKS.md'],
  ['columnas','Seis hojas','salida/contrato.md'], ['indice','Código','INVENTARIO.md'],
];
const inline = text => escape(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_,label,path) => {
    const section = files.find(item => item[2] === path);
    if (!section && !/^https:\/\//.test(path) && !/^(?:salida|ejemplo)\/[a-zA-Z0-9._-]+$/.test(path)) return label;
    return '<a rel="noreferrer" href="' + (section ? '#' + section[0] : path) + '">' + label + '</a>';
  });
function render(text) {
  const out = [];
  let table = false;
  let code = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('~~~')) {
      if (code) out.push('</pre>');
      else out.push('<pre>');
      code = !code;
      continue;
    }
    if (code) {
      const flow = line.match(/^(?:\s+)(\w+)\[([^\]]+)\]/);
      out.push(escape(flow ? flow[1] + '  ' + flow[2] : line.trim().replaceAll('-->', ' → ')) + '\n');
      continue;
    }
    if (line.startsWith('|')) {
      if (line.startsWith('|---')) continue;
      const tag = table ? 'td' : 'th';
      if (!table) out.push('<div class="table"><table>');
      table = true;
      out.push('<tr>' + line.split('|').slice(1,-1).map(v => '<' + tag + '>' + inline(v.trim()) + '</' + tag + '>').join('') + '</tr>');
      continue;
    }
    if (table) out.push('</table></div>');
    table = false;
    if (!line.trim()) continue;
    if (line.startsWith('#')) {
      const level = Math.min(4, line.split(' ')[0].length);
      out.push('<h' + level + '>' + inline(line.slice(level+1)) + '</h' + level + '>');
    } else out.push('<p>' + inline(line.replace(/^- /, '• ')) + '</p>');
  }
  if (table) out.push('</table></div>');
  return out.join('\n');
}
const nav = files.map(([id,label]) => '<a href="#'+id+'">'+label+'</a>').join('');
const pages = files.map(([id,,file]) => '<article id="'+id+'">'+render(read(file))+'</article>').join('');
const css = `*{box-sizing:border-box}body{margin:0 auto;background:#f3f6ef;color:#25364a;font:16px/1.6 system-ui,Arial,sans-serif}
main,nav{max-width:1180px;margin:auto}nav{display:flex;gap:.45rem;flex-wrap:wrap;padding:16px 0}
nav a{padding:.4rem .8rem;border:1px solid #d5e0c3;border-radius:20px;text-decoration:none;background:white;font-size:.95rem;font-weight:600}
nav a:hover,nav a:focus-visible{background:#e8f4c9}article{background:white;padding:clamp(16px,3vw,32px);border:1px solid #dfe7d2;border-top:4px solid #9cc10a;border-radius:12px;margin:0 0 20px;overflow-wrap:anywhere}
h1{font-size:clamp(1.45rem,3vw,2rem);line-height:1.2;margin:0 0 1rem;color:#223a12}
h2{font-size:1.32rem;color:#3f5b09;margin:1.5rem 0 .35rem}h3{margin:1rem 0 .4rem}p{margin:.65rem 0}
a{color:#456413;text-underline-offset:.18rem}table{border-collapse:collapse;width:100%;font-size:.92rem}
th{background:#eaf3d4;color:#344b0b;text-align:left}td,th{padding:.65rem;vertical-align:top;border-bottom:1px solid #e1e9d8}tr:nth-child(odd) td{background:#fafbf8}
.table{overflow-x:auto;margin:1rem 0}pre{background:#f4f7ed;border-left:4px solid #9cc10a;padding:14px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9rem}
@media(max-width:1190px){main{padding:0 10px}}@media print{nav{display:none}body{background:white;font-size:10pt}article{break-before:page;border:0;padding:0}article:first-of-type{break-before:auto}tr,h2,h3{break-inside:avoid}h2,h3{break-after:avoid}td,th{padding:4px;font-size:9pt}.table{overflow:visible}}`;
writeFileSync(join(here,'dossier.html'), '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>CAD-IA-01 · Ingeniería de fabricación</title><style>'+css+'</style><main><nav>'+nav+'</nav>'+pages+'</main></html>');
