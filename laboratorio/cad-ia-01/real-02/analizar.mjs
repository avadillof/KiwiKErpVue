import fs from 'node:fs'
import {join,basename} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import X from 'xlsx'
import Excel from 'exceljs'
import {arbol,leerSTEP} from './arbol.mjs'

const dir=fileURLToPath(new URL('.',import.meta.url))
const a='AG1NY202C400T16_RR', b=a.replace('202','203')
const archivo=process.argv[2]||join(process.env.USERPROFILE,'Desktop',a+'.zip')
const plantilla=process.argv[3]||join(process.env.USERPROFILE,'Downloads','Plantilla_ingenieria_'+a+'_REV05.xlsx')
const sha=v=>createHash('sha256').update(v).digest('hex')
const datos=fs.readFileSync(archivo)
assert(datos.length<40e6)
const z=await JSZip.loadAsync(datos)
const files=Object.values(z.files)
assert.equal(files.length,3)
const inventario=[]
let cad
for(const [ref,ext] of [[a,'.SLDASM'],[b,'.SLDASM'],[b,'.STEP']]){
  const encontrados=files.filter(e=>e.name.includes(ref)&&e.name.toUpperCase().endsWith(ext))
  assert.equal(encontrados.length,1)
  const e=encontrados[0]
  assert(e._data.uncompressedSize<40e6 && !/[\\/]/.test(e.name))
  const buf=await e.async('nodebuffer')
  const copia=join(process.env.USERPROFILE,'Desktop',e.name)
  const info={ref,archivo:e.name,bytes:buf.length,sha256:sha(buf),firma:buf.subarray(0,8).toString('hex'),
    copiaLocal:fs.existsSync(copia)?sha(fs.readFileSync(copia))===sha(buf):null}
  inventario.push(info)
  if(ext==='.STEP') cad=leerSTEP(buf.toString('latin1'),b)
  else {
    info.contenedor=info.firma==='d0cf11e0a1b11ae1'?'CFB':info.firma.startsWith('504b0304')?'ZIP':'Sin firma inicial CFB ni ZIP'
    info.literal={}
    for(const token of ['.sldprt','.sldasm','.slddrw','.step','.stp',ref,'SolidWorks','Configuration','Description','Material']){
      info.literal[token]=['latin1','utf16le'].some(enc=>[token,token.toLowerCase(),token.toUpperCase()].some(v=>buf.includes(Buffer.from(v,enc))))
    }
  }
}
await JSZip.loadAsync(datos,{checkCRC32:true})
const libro=fs.readFileSync(plantilla)
const w=X.read(libro,{type:'buffer',cellFormula:false})
const rows=n=>X.utils.sheet_to_json(w.Sheets[n],{header:1,blankrows:true,raw:true,defval:''}).slice(1)
const articulos=new Map(rows('Artículos necesarios').map(([nombre,descripcion,papel,fabrica,original])=>[nombre,{nombre,descripcion,papel,fabrica,original}]))
const enlaces=rows('Materiales').map(([p,c,q,unidad,rev],i)=>{
  assert.equal(unidad,'Unit(s)')
  assert.equal(rev,'01')
  return {p,c,q:Number(q),id:i+2}
})
const modelo=arbol(articulos,enlaces,a)
const comparacion=[], vistos=new Set()
for(const x of modelo.resumen){
  const candidatos=cad.resumen.filter(y=>y.nombre===x.nombre || (/^(Arandelas |Casquillos |Tornillos |Chavetas |Tóricas )/.test(y.nombre)&&y.nombre.split('_').at(-1)===x.nombre))
  for(const y of candidatos.length?candidatos:[null]){
    if(y) vistos.add(y.id)
    comparacion.push([x.nombre,x.total,x.grupo?'Con hijos':'Terminal',y?.nombre,y?.total,y?.id,
      !y?'Sin correspondencia directa':y.nombre===x.nombre?'Literal':'Sufijo candidato',
      !y?'Pendiente':candidatos.length>1?'Ambigua · sin fusionar':x.total===y.total?'Mismo total':'Revisar cantidad'])
  }
}
for(const y of cad.resumen)if(!vistos.has(y.id))comparacion.push([null,null,null,y.nombre,y.total,y.id,'Solo etiqueta STEP','Pendiente'])
const informe={zip:basename(archivo),sha256:sha(datos),inventario,plantilla:basename(plantilla),hashPlantilla:sha(libro),modelo,cad,comparacion}
const write=(name,data)=>fs.writeFileSync(join(dir,name),data)
write('evidencia.json',JSON.stringify(informe,null,2))
const excel=new Excel.Workbook()
function hoja(nombre,titulos,anchos,filas){
  const h=excel.addWorksheet(nombre,{views:[{state:'frozen',ySplit:1,xSplit:1}],pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:1'}})
  h.columns=anchos.map(width=>({width}))
  h.addRows([titulos,...filas])
  h.autoFilter={from:'A1',to:{row:filas.length+1,column:titulos.length}}
  h.eachRow((row,i)=>{
    const alerta=row.values.includes('Revisar cantidad')||row.values.includes('Ambigua · sin fusionar')
    const fondo=i===1?'224437':alerta?'FFF0D5':row.values.includes('Con hijos')?'E8F3CE':i%2?'F3F7F6':'FFFFFF'
    let lineas=1
    row.eachCell({includeEmpty:true},(cell,j)=>{
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+fondo}}
      cell.font={name:'Calibri',size:11,bold:i===1||j===1,color:{argb:i===1?'FFFFFFFF':'FF193B37'}}
      cell.alignment={vertical:'middle',wrapText:true}
      lineas=Math.max(lineas,Math.ceil(String(cell.value??'').length/(anchos[j-1]*0.83)))
    })
    row.height=10+16*lineas
  })
}
hoja('Lectura',['CAD-IA-01 · Laboratorio','Resultado y alcance'],[33,110],[
 ['202 · Prioridad','El SLDASM por sí solo no se ha podido resolver. La hoja 202 procede de '+basename(plantilla)+', Materiales, revisión 01. Pendiente cotejar con la revisión vigente de KiwiKERP.'],
 ['203 · CAD exportado',cad.cabecera.split('FILE_NAME')[0]+' · SwSTEP 2.0 · SolidWorks 2022 · 05/03/2026 10:03:48. Sin vínculo comprobado a la configuración del nativo.'],
 ['Estructura 203',cad.filas.length+' líneas por padre, '+cad.resumen.filter(x=>x.grupo).length+' subconjuntos, '+cad.terminales+' ocurrencias terminales. Los niveles parten de 1 bajo la raíz.'],
 ['Cómo leer','Cada uso NAUO cuenta una vez por padre. Los totales multiplican por la ruta. Los terminales pueden incluir geometría agrupada. No sumar conjuntos con sus hijos.'],
 ['Contraste','Dos variantes distintas. Los totales por código son candidatos de revisión. No sustituir códigos, sumar ambiguos ni importar automáticamente.'],
 ['Tornillería','TE 10-25 y TAI 10-25 tienen cantidades inversas. Revisar por separado. 81-R74 y 81-R741 son etiquetas diferentes.'],
 ['Disponibilidad documental','Cero SLDPRT entregados. Los dos ensamblajes son cabeceras de variantes. Cantidad y nombres de ficheros nativos pendientes sin determinar. Los nombres .stp son etiquetas del STEP.'],
 ['Siguiente entrega','Por variante, Pack and Go con carpetas, referencias y suprimidos, configuración activa, BOM indentada y STEP del mismo guardado. Para comparar, exportación vigente multinivel 202 del ERP.'],
 ['ZIP · SHA256',sha(datos)],['REV05 · SHA256',sha(libro)]
])
hoja('Inventario',['Documento','Bytes','Inicio hex','SHA256','Copia idéntica en escritorio'],[66,16,24,72,22],inventario.map(i=>[i.archivo,i.bytes,i.firma,i.sha256,i.copiaLocal===null?'Sin copia':i.copiaLocal?'Sí':'Diferente']))
hoja('202 plantilla',['Posición','Nivel','Código','Por padre','Total','Padre','Tipo','Fabricar según plantilla','Descripción','Fila Materiales'],[16,10,26,13,12,25,17,20,48,15],modelo.filas.map(l=>[l.pos,l.nivel,l.c,l.q,l.total,l.p,l.tipo,articulos.get(l.c).fabrica,articulos.get(l.c).descripcion,l.ids.join(', ')]))
hoja('203 STEP',['Posición','Nivel','Nombre STEP','Por padre','Total','Tipo','Padre','Def. padre','Def. hija','Usos # STEP'],[14,10,57,13,11,16,40,13,13,55],cad.filas.map(l=>[l.pos,l.nivel,'    '.repeat(l.nivel-1)+l.nombre,l.q,l.total,l.tipo,l.padre,l.p,l.c,l.ids.join(', ')]))
hoja('Contraste',['202 · REV05','Total 202','Tipo 202','203 · STEP','Total 203','Def. 203','Criterio','Resultado provisional'],[25,13,16,60,13,12,31,29],comparacion)
hoja('203 fuentes a verificar',['Def.','Etiqueta exportada','Total','Clase estructural','PRODUCT','Representación','Fichero nativo'],[14,59,12,23,14,20,32],cad.resumen.map(x=>[x.id,x.nombre,x.total,x.grupo?'Con hijos':'Terminal',cad.nodos[x.id].producto,cad.nodos[x.id].representacion,'Sin verificar']))
hoja('203 usos',['# uso','NAUO','Padre','Hijo','Etiqueta','# forma','# contexto'],[15,16,14,14,65,16,16],cad.enlaces.map(l=>[l.id,l.uso,l.p,l.c,cad.nodos[l.c].nombre,l.forma,l.contexto]))
write('BOM.xlsx',await excel.xlsx.writeBuffer())
console.log(cad.filas.length,cad.terminales,modelo.filas.length,modelo.terminales,comparacion.filter(r=>r[7]==='Revisar cantidad'),inventario.map(i=>[i.copiaLocal,i.literal]))
