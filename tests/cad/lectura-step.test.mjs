import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import JSZip from 'jszip'
import {leerSTEP} from '../../src/views/Fabricacion/Cad/arbol.mjs'
import {estructura} from '../../src/views/Fabricacion/Cad/montaje.mjs'
import {clasificar} from '../../src/views/Fabricacion/Cad/lotes.mjs'
import {attach} from '../../src/views/Fabricacion/Cad/entrada.js'
import {prepare,proyecto,cantidades} from '../../src/views/Fabricacion/Cad/modelo.mjs'
import {importar,conciliar} from '../../src/views/Fabricacion/Cad/articulos.mjs'
import {situacion} from '../../src/views/Fabricacion/Cad/aspecto.mjs'

const LARGA='PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE',CORTA='PRODUCT_DEFINITION_FORMATION'
/** Un STEP mínimo, sin geometría: nombres de las definiciones, la primera es la raíz, y relaciones [padre, hijo]. */
function step(names,links,formation=()=>LARGA){
  const out=[],d=i=>10*i+13
  names.forEach((name,i)=>{
    const k=10*(i+1),kind=formation(i)
    out.push(`#${k}=PRODUCT('${name}','${name}','',(#1));`,`#${k+1}=${kind}('','',#${k}${kind===LARGA?',.NOT_KNOWN.':''});`,`#${k+3}=PRODUCT_DEFINITION('design','',#${k+1},#2);`)
  })
  links.forEach(([p,c],i)=>{
    const k=1000+10*i
    out.push(`#${k}=NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i+1}','','',#${d(p)},#${d(c)},$);`,`#${k+1}=PRODUCT_DEFINITION_SHAPE('','',#${k});`,`#${k+2}=CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(#3,#${k+1});`)
  })
  return 'ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n'+out.join('\n')+'\nENDSEC;\nEND-ISO-10303-21;'
}
const resumen=t=>({nombres:Object.values(t.nodos).map(n=>n.nombre),filas:t.filas.map(f=>[f.padre,f.nombre,f.q,f.total]),terminales:t.terminales})
const hash=v=>createHash('sha256').update(v).digest('hex')
/** Lo mismo que hace el inventario del paquete con cada archivo. */
function archivo(path,bytes){
  const name=path.split('/').pop(),type=name.split('.').pop().toLowerCase()
  const doc={path,name,type,hash:hash(bytes),size:bytes.length,note:''}
  if(type==='step'||type==='stp')try{doc.cad=estructura(Buffer.from(bytes).toString('latin1').trim());doc.title=doc.cad.nodos[doc.cad.raiz].nombre}catch(e){doc.note='Solo geometría · '+e.message}
  return doc
}
const pdf=path=>archivo(path,'%PDF-'+path)

test('Las dos formas de PRODUCT_DEFINITION_FORMATION dan la misma estructura, también mezcladas',()=>{
  const names=['Raiz','Grupo','Pieza'],links=[[0,1],[0,2],[1,2],[1,2]]
  const larga=resumen(leerSTEP(step(names,links),'Raiz'))
  assert.deepEqual(larga,{nombres:names,filas:[['Raiz','Grupo',1,1],['Grupo','Pieza',2,2],['Raiz','Pieza',1,1]],terminales:3})
  assert.deepEqual(resumen(leerSTEP(step(names,links,()=>CORTA),'Raiz')),larga)
  assert.deepEqual(resumen(leerSTEP(step(names,links,i=>i%2?CORTA:LARGA),'Raiz')),larga)
})
test('Las comprobaciones de integridad no se relajan con ninguna de las dos',()=>{
  for(const kind of [LARGA,CORTA]){
    const ok=step(['Raiz','A','B'],[[0,1],[0,2]],()=>kind)
    assert.doesNotThrow(()=>leerSTEP(ok,'Raiz'))
    assert.throws(()=>leerSTEP(ok.replace(new RegExp('#21='+kind+'.*\n'),''),'Raiz'),'definición sin formación')
    assert.throws(()=>leerSTEP(ok.replace(/#20=PRODUCT\(.*\n/,''),'Raiz'),'formación sin producto')
    assert.throws(()=>leerSTEP(ok.replace(/#1012=CONTEXT.*\n/,''),'Raiz'),'relación sin posición')
    assert.throws(()=>leerSTEP(step(['Raiz','A','B'],[[0,1]],()=>kind),'Raiz'),'dos raíces')
    assert.throws(()=>leerSTEP(step(['Raiz','A','B'],[[0,1],[1,2],[2,1]],()=>kind),'Raiz'),'ciclo')
    assert.throws(()=>leerSTEP(ok,'Otra'))
  }
})
test('Una pieza suelta es un archivo de su montaje; un subconjunto con varias piezas sigue siendo un conjunto',()=>{
  const files=[
    archivo('p/Cuerpo.step',step(['Cuerpo','Cuerpo-SOLIDO'],[[0,1]],()=>CORTA)),
    archivo('p/Tapa.step',step(['Tapa'],[])),
    archivo('Valvula.step',step(['Valvula','Cuerpo','Tapa','Actuador','Motor','Eje'],[[0,1],[0,2],[0,3],[3,4],[3,5]])),
    archivo('Actuador.step',step(['Actuador','Motor','Eje'],[[0,1],[0,2]])),
    archivo('p/Motor.step',step(['Motor','Motor-SOLIDO'],[[0,1]],()=>CORTA)),
    archivo('p/Ajena.step',step(['Ajena','Ajena-SOLIDO'],[[0,1]],()=>CORTA)),
    pdf('Cuerpo.pdf'),pdf('Condiciones de venta.pdf')
  ]
  const r=clasificar(files),code=id=>r.products.find(p=>p.id===id)?.code,at=n=>r.docs.find(d=>d.name===n)
  assert.deepEqual(r.products.map(p=>p.code).sort(),['Actuador','Ajena','Valvula'])
  assert.deepEqual(r.suggestions.map(x=>[code(x.from),code(x.to)]),[['Valvula','Actuador']])
  assert.deepEqual(['Cuerpo.step','Tapa.step','Motor.step','Cuerpo.pdf'].map(n=>code(at(n).binding)),['Valvula','Valvula','Actuador','Valvula'])
  assert.equal(at('Condiciones de venta.pdf').binding,'')
  assert.equal(at('Condiciones de venta.pdf').warning,'Sin vincular')
})
test('Si hay duda, la pieza no se asigna: dos montajes posibles, otra revisión o dos versiones',()=>{
  const parte=()=>step(['Eje','Eje-SOLIDO'],[[0,1]],()=>CORTA),products=f=>clasificar(f).products.map(p=>p.name).sort()
  const uno=step(['Uno','Eje','A'],[[0,1],[0,2]]),dos=step(['Dos','Eje','B'],[[0,1],[0,2]])
  assert.deepEqual(products([archivo('Uno.step',uno),archivo('Eje.step',parte())]),['Uno'])
  assert.deepEqual(products([archivo('Uno.step',uno),archivo('Dos.step',dos),archivo('Eje.step',parte())]),['Dos','Eje','Uno'])
  assert.deepEqual(products([archivo('Uno REV B.step',uno),archivo('Eje REV A.step',parte())]),['Eje','Uno'])
  assert.deepEqual(products([archivo('Uno.step',uno),archivo('a/Eje.step',parte()),archivo('b/Eje.step',parte()+'\n')]).filter(n=>n==='Eje').length,2)
})
test('Añadir a mano el STEP de una pieza no cambia el conjunto ni su lista',()=>{
  const s={ref:'Raiz',docs:[],label:'',config:'',revision:''}
  assert.equal(attach(s,{name:'Raiz.step',type:'step',hash:'a',ref:'Raiz',tree:leerSTEP(step(['Raiz','Eje','A'],[[0,1],[0,2]],()=>CORTA),'Raiz')}),'')
  const before=JSON.stringify(s.cad)
  assert.equal(attach(s,{name:'Eje.step',type:'step',hash:'b',part:'Eje'}),'')
  assert.match(attach(s,{name:'Otra.step',type:'step',hash:'c',part:'Otra'}),/no figura/)
  assert.equal(JSON.stringify(s.cad),before)
  assert.equal(s.docs.length,2)
})

// El paquete de 14 archivos, generado con el mismo programa que el ZIP de prueba. CAD_PORTAMINAS=<ruta> lo repite con el ZIP original.
const ZIP=process.env.CAD_PORTAMINAS||new URL('./portaminas-opencascade.zip',import.meta.url)
test('Portaminas: un conjunto, seis piezas de una unidad y todos sus archivos',{skip:!existsSync(ZIP)&&'Falta el ZIP'},async()=>{
  const PIEZAS=['QA-LAPIZ-MINA','QA-PM-CLIP','QA-PM-CUERPO','QA-PM-MUELLE','QA-PM-PULSADOR','QA-PM-PUNTA']
  const zip=await JSZip.loadAsync(readFileSync(ZIP)),files=[]
  for(const f of Object.values(zip.files))if(!f.dir){
    const bytes=await f.async('nodebuffer')
    if(/\.step$/i.test(f.name))assert.ok(!bytes.includes(LARGA)&&bytes.includes(CORTA),f.name+' es el exportado por OpenCascade, sin adaptar')
    files.push(archivo(f.name,bytes))
  }
  assert.equal(files.length,14)
  const r=clasificar(files)
  assert.deepEqual(r.products.map(p=>p.code),['QA-PORTAMINAS'])
  assert.deepEqual(r.suggestions,[])
  const [p]=r.products
  assert.equal(p.docs.length,14)
  assert.deepEqual(r.docs.filter(d=>d.part).map(d=>d.part).sort(),PIEZAS)
  assert.ok(r.docs.every(d=>!d.warning))
  const cad=p.step.cad
  assert.equal(Object.keys(cad.nodos).length,7)
  assert.equal(cad.enlaces.length,6)
  assert.equal(cad.terminales,6)
  assert.deepEqual(cad.filas.map(f=>f.nombre).sort(),PIEZAS)
  assert.ok(cad.filas.every(f=>f.q===1&&f.total===1&&f.padre==='QA-PORTAMINAS'))
  assert.ok(cad.enlaces.every(l=>l.matrix),'cada pieza con su posición, para el visor')

  const s={...prepare(cad,p.code),ref:p.code},plan=proyecto(s)
  const needs=cantidades(plan).needs
  for(const n of s.nodes.values())if(n.id!==s.root)assert.equal(needs[plan.ids.get(n.id)],1,n.name)
  const item=(pkid,code)=>({pkid,code,description:'Artículo '+code,active:true,uom:'Ud',supplyStrategy:'BUY',boms:[]})
  const found=conciliar(s,importar({complete:true,totalElements:2,products:[item(1,'QA-LAPIZ-MINA'),item(2,'QA-LAPIZ-CUERPO')]},''))
  const states=Object.fromEntries([...s.nodes.values()].map(n=>[s.cad.nodos[n.id].nombre,situacion(n,found.get(n.id))]))
  assert.equal(states['QA-LAPIZ-MINA'],'exacto')
  assert.ok(Object.entries(states).every(([k,v])=>k==='QA-LAPIZ-MINA'||v==='nada'),JSON.stringify(states))
  assert.ok([...s.nodes.values()].every(n=>n.action==='Pendiente'&&!n.link),'nada se confirma solo')
})
