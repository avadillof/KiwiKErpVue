import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import X from 'xlsx'
import {arbol} from './arbol.mjs'
const dir=fileURLToPath(new URL('.',import.meta.url))
const leer=n=>fs.readFileSync(join(dir,n))
const {modelo,cad,inventario,comparacion}=JSON.parse(leer('evidencia.json'))
const w=X.read(leer('BOM.xlsx'),{type:'buffer'})
const filas=n=>X.utils.sheet_to_json(w.Sheets[n],{header:1}).slice(1)
assert.equal(filas('203 usos').length,231)
assert.equal(filas('202 plantilla').length,89)
assert.equal(filas('203 STEP').length,88)
assert.equal(filas('203 fuentes a verificar').length,85)
assert.equal(new Set(cad.enlaces.map(l=>l.contexto)).size,231)
assert.equal(new Set(cad.enlaces.map(l=>l.id)).size,231)
assert.equal(cad.terminales,225)
assert.equal(cad.filas.filter(l=>l.nombre.endsWith('TAI 8-20')).reduce((n,l)=>n+l.total,0),53)
assert.deepEqual(filas('203 STEP').map(r=>[r[2].trim(),r[3],r[4]]),cad.filas.map(l=>[l.nombre,l.q,l.total]))
const demo=new Map(['a','b','c'].map(nombre=>[nombre,{nombre}]))
const edges=[{p:'a',c:'b',q:2,id:1},{p:'b',c:'c',q:4,id:2}]
assert.equal(arbol(demo,edges,'a').terminales,8)
assert.throws(()=>arbol(demo,[...edges,{p:'c',c:'a',q:1,id:3}],'a'),/Ciclo/)
assert.throws(()=>arbol(demo,edges.slice(0,1),'a'),/desconectados/)
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const bloques=(arbol,p)=>{
  const l=arbol.filas.filter(f=>f.p===p)
  return l.map(f=>{
    const detalle='<span><small>'+f.pos+' &nbsp; </small>'+esc(f.nombre)+'</span><b>× '+f.q+'</b>'
    return f.tipo==='Terminal'?'<div class="pieza">'+detalle+'</div>':'<details open><summary>'+detalle+'</summary><section>'+bloques(arbol,f.c)+'</section></details>'
  }).join('')
}
const tabla=r=>'<table>'+r.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table>'
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CAD-IA-01 · 202 y 203</title><style>'+
'body{font:16px/1.5 system-ui;color:#173936;background:#f4f7f5;max-width:1120px;margin:auto;padding:3vw}h1,h2{line-height:1.2}small,a{color:#496351}article{background:white;border:1px solid #d5e0dc;border-radius:16px;padding:2vw;margin:22px 0;overflow:auto}summary,.pieza{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid #e8eee8}summary{cursor:pointer;background:#eef5da;font-weight:650}summary:before{content:"▸"}details[open]>summary:before{content:"▾"}section{margin-left:1.3em;border-left:2px solid #aac861}b{margin-left:auto;white-space:nowrap}td{padding:9px;border-bottom:1px solid #dae4dc}tr:first-child{background:#234538;color:white}nav{display:flex;gap:20px;flex-wrap:wrap}a{font-weight:bold}aside{background:#fff3d8;padding:14px;border-radius:10px}button{padding:8px 14px;background:white;border:1px solid #879e70;border-radius:7px;cursor:pointer} @media print{nav,button{display:none}article{break-before:page;overflow:visible}body{font-size:10pt}tr,.pieza,summary{break-inside:avoid}}</style>'+
'<small>KiwiKERP · CAD-IA-01 / 02 · STANDARD · Uso local</small><h1>Válvulas 202 y 203</h1><nav><a href="#base">202 · Ingeniería</a><a href="#step">203 · Árbol STEP</a><a href="#dif">Diferencias</a><a href="#pack">Entrega necesaria</a></nav>'+
'<article><h2>Qué se puede demostrar</h2>'+tabla([['Archivo recibido','Bytes','Lectura'],...inventario.map((i,k)=>[i.archivo,i.bytes.toLocaleString('es-ES'),k===2?'Estructura y geometría exportadas':'Inventario y huella'])])+
'<p>CRC del ZIP correcto. Las tres copias locales coinciden por SHA-256. Los dos SLDASM carecen de firma inicial CFB y ZIP. La búsqueda de texto ASCII y UTF-16LE no localizó rutas .sldprt ni .sldasm legibles en las grafías ensayadas. Esto no demuestra que estén vacíos o dañados.</p>'+
'<aside>En ambos nativos quedan por verificar la configuración activa y las alternativas, componentes, estados de supresión, exclusiones de BOM, propiedades por configuración, materiales, revisiones y enlaces externos. El ZIP aporta dos ensamblajes y cero archivos SLDPRT. El número exacto de archivos pendientes se desconoce.</aside></article>'+
'<article id="base"><h2>202 · '+esc(modelo.raiz)+'</h2><p>Plantilla de ingeniería REV05, lista 01. 89 líneas, diez componentes directos. Los grupos lógicos y las materias primas siguen la estructura de fabricación. Pendiente comprobar la revisión vigente de KiwiKERP. Cada cantidad corresponde a una unidad del padre inmediato.</p>'+bloques(modelo,modelo.raiz)+'</article>'+
'<article id="step"><h2>203 · '+esc(cad.nodos[cad.raiz].nombre)+'</h2><p>STEP AP203 del 05/03/2026, 10:03:48 · SolidWorks 2022 · SwSTEP 2.0. Esta versión corresponde al exportador. La definición de producto indica UNKNOWN y la formación ANY. No identifican la configuración nativa.</p>'+
'<p>86 productos incluida la raíz. 6 subconjuntos, 79 definiciones terminales y 225 ocurrencias terminales en cuatro niveles. Cada una de las 231 relaciones tiene un contexto de representación. Los 83 sólidos MANIFOLD_SOLID_BREP son entidades geométricas, no un recuento de piezas.</p>'+
'<button onclick="this.parentNode.querySelectorAll(&quot;details&quot;).forEach(d=>d.open=false)">Plegar ramas</button> <button onclick="this.parentNode.querySelectorAll(&quot;details&quot;).forEach(d=>d.open=true)">Expandir todo</button><p>Cantidad por padre · Pulsa el nombre de un conjunto para desplegarlo.</p>'+bloques(cad,cad.raiz)+'</article>'+
'<article id="dif"><h2>Qué revisar en Ingeniería</h2><p>203 menciona AUMA Sa 10.2 y contiene la rama SA(R). La plantilla 202 incluye V32020 y su nombre de archivo nativo omite AUMA. Para confirmar un cambio de accionamiento hace falta la configuración de la 202.</p>'+
'<p>La 202 agrupa la tornillería en TOR-ACOP-. El STEP coloca ocho A 16 y ocho TE 16-45 directamente bajo la raíz. La plantilla incluye otras ocho A 16 bajo el reductor. Revisar también el sufijo -TR antes de equiparar tornillos.</p>'+
tabla([['Código REV05','Total 202','Etiqueta 203','Total 203','Criterio'],...comparacion.filter(r=>r[7]==='Revisar cantidad'||r[7]?.includes('Ambigua')).map(r=>[r[0],r[1],r[3],r[4],r[6]])])+
'<p>81-R741 figura aparte con una unidad. Las tóricas T 60-5 se desglosan en cuatro horizontales y una vertical. T 62-2,5 aparece bajo dos etiquetas. Se mantienen separadas. TAI 8-20 suma 32 + 21 en ambos modelos.</p><p>El Excel detalla los 33 nombres literales, 20 candidatos por sufijo y las etiquetas sin emparejar. Estas diferencias entre fuentes y variantes requieren revisión.</p></article>'+
'<article id="pack"><h2>Qué pedir al diseñador</h2><ol><li>Primero 202, después 203. Abrir la configuración usada en fabricación. Exportar Buscar referencias con rutas y referencias rotas. Anotar revisión, configuración y fecha.</li><li>Enviar un ZIP por variante con Pack and Go, conservando carpetas, piezas, subconjuntos, referencias externas, Toolbox y suprimidos. Identificar piezas virtuales y documentos de biblioteca. Recuperar antes los archivos ausentes del PDM.</li><li>De la misma configuración reconstruida, exportar la lista indentada con posición, padre, código, archivo, configuración por componente, cantidad por padre, unidad y exclusiones. Adjuntar STEP con estructura. Si solo se puede entregar una exportación, priorizar la lista indentada 202.</li><li>Adjuntar la lista de materiales multinivel vigente de KiwiKERP con revisión, fecha, unidades y conjuntos fantasma.</li></ol><p>Para automatizar la lectura nativa en Ingeniería, usar SOLIDWORKS con su API o Document Manager instalado y con licencia válida para la versión. Las claves permanecen en el equipo de Ingeniería. Confirmar las cantidades de fabricación con la lista de la configuración reconstruida.</p></article></html>'
fs.writeFileSync(join(dir,'Informe.html'),html)
const zip=new JSZip()
for(const n of ['Informe.html','BOM.xlsx','evidencia.json','analizar.mjs','arbol.mjs','entrega.mjs','README.md'])zip.file(n,leer(n))
const out=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
await JSZip.loadAsync(out,{checkCRC32:true})
fs.writeFileSync(join(dir,'CAD-IA-01-02.zip'),out)
console.log('Verificación correcta',w.SheetNames,out.length)
