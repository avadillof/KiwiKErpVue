import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import JSZip from 'jszip'
import {estructura} from '../../src/views/Fabricacion/Cad/montaje.mjs'
import {prepare} from '../../src/views/Fabricacion/Cad/modelo.mjs'
import {conciliar,importar} from '../../src/views/Fabricacion/Cad/articulos.mjs'
import {fiables,foto,propuesta} from '../../src/views/Fabricacion/Cad/propuesta.mjs'
import {estado,restaurar} from '../../src/views/Fabricacion/Cad/guardado.mjs'
import {nueva,operacion} from '../../src/views/Fabricacion/Cad/ruta.mjs'
import {comparar,decidir,deriva,esperando,heredar,porDecidir,precargar,recuento,sinDecidir} from '../../src/views/Fabricacion/Cad/reuso.mjs'

const zip=await JSZip.loadAsync(readFileSync(new URL('./CAD-IA-Pruebas-Portaminas.zip',import.meta.url)))
const step=await Object.values(zip.files).find(f=>/QA-PORTAMINAS\.step$/.test(f.name)).async('string')
const BUY=['QA-PM-PUNTA','QA-PM-PULSADOR','QA-PM-CLIP','QA-PM-MUELLE','QA-LAPIZ-MINA']
/** Como si se exportara otra vez: otra fecha y otros números internos. */
const otraVez=raw=>raw.replace(/#(\d+)/g,(_,n)=>'#'+(Number(n)+5000)).replace(/'20\d\d-[^']*'/,"'2027-02-02T10:00:00'")
/** El mismo conjunto con el clip un milímetro más largo. */
const clipLargo=raw=>{
  const at=raw.indexOf("'QA-PM-CLIP'"),next=/CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(([^)]*)\)/g
  let hit,last
  const clip=estructura(raw),id=Object.keys(clip.nodos).find(k=>clip.nodos[k].nombre==='QA-PM-CLIP'),was=clip.nodos[id].firma
  next.lastIndex=at
  while((hit=next.exec(raw))){
    last=raw.slice(0,hit.index)+hit[0].replace(/\(([^()]*)\)$/,(_,v)=>'('+v.split(',').map((x,i)=>i?x:String(Number(x)+1)).join(',')+')')+raw.slice(hit.index+hit[0].length)
    if(estructura(last).nodos[id].firma!==was)return last
  }
}
const sesion=(raw,ref,hash,docs=[])=>{const s=prepare(estructura(raw),ref);return Object.assign(s,{docs:[{name:ref+'.step',type:'step',hash},...docs],stepLink:hash,source:ref+'.step',config:'',revision:'',altas:[]})}
const de=(s,name)=>[...s.nodes.values()].find(n=>s.cad.nodos[n.id].nombre===name)
const articulo=(pkid,code,make)=>({pkid,code,description:'Art. '+code,active:true,uom:'Ud',technicalClassPath:make?'Escritura':'Producto',manufacturingNature:'PHYSICAL',supplyStrategy:make?'MAKE':'BUY',manufacturingProcessLabel:make?'RUT-'+code+' Rev. 01':null,tracking:make?'SERIAL':'NONE',boms:make?[{revision:'01',status:'DRAFT'}]:[]})
const catalogo=(change=x=>x)=>{const products=['QA-PORTAMINAS','QA-PM-CUERPO',...BUY].map((c,i)=>change(articulo(i+1,c,i<2)));return importar({products,complete:true,totalElements:products.length},'')}
const PDF=[...BUY,'QA-PM-CUERPO'].map(c=>({name:c+'.pdf',type:'pdf',hash:'pdf-'+c}))
/** El expediente aprobado, tal como queda guardado después de crear los borradores. */
function anterior(){
  const s=sesion(step,'QA-PORTAMINAS','h1',PDF),cat=catalogo()
  for(const n of s.nodes.values()){
    const item=cat.rows.find(r=>r.code===s.cad.nodos[n.id].nombre)
    Object.assign(n,{action:'Reutilizar',link:item.id,code:item.code,ack:true,mode:item.supply,reason:'Plano',tracking:item.tracking,quality:'No aplica',foto:foto(item)})
  }
  const body=de(s,'QA-PM-CUERPO'),root=s.nodes.get(s.root),parts=s.cad.filas.map(f=>f.c)
  body.materias=[{code:'TUBO',description:'Tubo',productId:90,quantity:1,unit:'Ud'}]
  body.ruta=nueva('QA-PM-CUERPO','Cuerpo',{approved:true,applied:{process:'RUT-QA-PM-CUERPO'},operations:[operacion({phaseId:1,materials:['mat:p90']})]})
  root.ruta=nueva('QA-PORTAMINAS','Montaje',{approved:true,applied:{process:'RUT-QA-PORTAMINAS'},operations:[operacion({phaseId:2,delivered:[...parts]}),operacion({phaseId:3,materials:[...parts]})]})
  return restaurar(JSON.parse(JSON.stringify(estado(s))),JSON.parse(JSON.stringify(s.cad)))
}
const APROBADO={id:7,reference:'QA-PORTAMINAS',approved:true}
const envio=(s,cat)=>{const p=propuesta(s,conciliar(s,cat));return {create:p.articles.filter(a=>a.decision==='CREATE').map(a=>a.name),pending:p.articles.filter(a=>a.decision==='PENDING').map(a=>a.name),routes:p.articles.filter(a=>a.route).map(a=>a.name),p}}

test('la forma de una pieza no depende de cuándo se exportó, y cambia si cambia una medida',()=>{
  const a=estructura(step),b=estructura(otraVez(step)),by=cad=>Object.fromEntries(Object.values(cad.nodos).map(n=>[n.nombre,n.firma]))
  assert.deepEqual(by(a),by(b))
  assert.equal(new Set(Object.values(by(a)).filter(Boolean)).size,6)
  const c=by(estructura(clipLargo(step)))
  assert.deepEqual(Object.keys(c).filter(k=>c[k]!==by(a)[k]),['QA-PM-CLIP'])
})
test('un artículo que ya existe trae su suministro, y validar sigue siendo de Ingeniería',()=>{
  const s=sesion(step,'QA-PORTAMINAS','h9'),cat=catalogo(p=>p.code==='QA-PM-CLIP'?{...p,supplyStrategy:'MAKE_OR_BUY'}:p.code==='QA-PM-MUELLE'?{...p,supplyStrategy:null}:p)
  precargar(s,conciliar(s,cat))
  assert.deepEqual(['QA-PORTAMINAS','QA-PM-CUERPO','QA-PM-PUNTA','QA-PM-CLIP','QA-PM-MUELLE'].map(c=>de(s,c).mode),['MAKE','MAKE','BUY','UNKNOWN','BUY'])
  assert.ok([...s.nodes.values()].every(n=>n.action==='Pendiente'&&!n.ack))
  // Lo que Ingeniería cambie después no se vuelve a poner.
  de(s,'QA-PM-PUNTA').mode='SUBCONTRACT'
  precargar(s,conciliar(s,cat))
  assert.equal(de(s,'QA-PM-PUNTA').mode,'SUBCONTRACT')
})
test('caso 1: el mismo portaminas no propone ni artículos, ni listas, ni rutas',()=>{
  const old=anterior(),was=JSON.stringify(estado(old)),s=sesion(step,'QA-PORTAMINAS','h1',PDF),cat=catalogo()
  const r=comparar(s,old)
  assert.equal(r.same,true);assert.equal(r.files,true)
  heredar(s,old,r.rows,cat,APROBADO)
  const {create,pending,routes,p}=envio(s,cat)
  assert.deepEqual([create,pending,routes],[[],[],[]])
  assert.ok(p.articles.every(a=>a.decision==='REUSE'&&a.reviewed))
  assert.equal(porDecidir(s).length,0)
  // La lista del cuerpo sigue llevando su tubo: si no, parecería otra lista.
  assert.ok(p.lines.some(l=>l.component==='mat:p90'))
  assert.equal(JSON.stringify(estado(old)),was,'el anterior solo se lee')
  // Exportado otra vez, sin cambiar nada, es lo mismo aunque la huella sea otra.
  assert.equal(comparar(sesion(otraVez(step),'QA-PORTAMINAS','h2',PDF),old).same,true)
})
test('si alguien ha cambiado una ficha desde entonces, se dice y se vuelve a validar solo esa',()=>{
  const old=anterior(),s=sesion(step,'QA-PORTAMINAS','h1',PDF),cat=catalogo(p=>p.code==='QA-PM-CLIP'?{...p,supplyStrategy:'MAKE'}:p.code==='QA-PM-CUERPO'?{...p,boms:[...p.boms,{revision:'02',status:'ACTIVE'}]}:p),{rows}=comparar(s,old)
  heredar(s,old,rows,cat,APROBADO)
  assert.deepEqual(rows.filter(r=>r.drift?.length).map(r=>r.name),['QA-PM-CUERPO','QA-PM-CLIP'])
  assert.match(rows.find(r=>r.name==='QA-PM-CUERPO').drift[0],/otra revisión de la lista de materiales: 02/)
  assert.deepEqual([...s.nodes.values()].filter(n=>!n.ack).map(n=>n.code),['QA-PM-CUERPO','QA-PM-CLIP'])
  // Publicar el borrador no es un cambio.
  assert.deepEqual(deriva(foto(catalogo().rows[0]),catalogo(p=>({...p,boms:p.boms.map(b=>({...b,status:'ACTIVE'}))})).rows[0]),[])
})
test('lo que no se aprobó se copia sin darlo por validado',()=>{
  const s=sesion(step,'QA-PORTAMINAS','h1',PDF),old=anterior(),cat=catalogo()
  heredar(s,old,comparar(s,old).rows,cat,{...APROBADO,approved:false})
  assert.ok([...s.nodes.values()].every(n=>n.action==='Reutilizar'&&!n.ack))
})
test('caso 2: una variante con otro clip solo da de alta el clip y el conjunto',()=>{
  const raw=clipLargo(step).replaceAll("'QA-PM-CLIP'","'QA-PM-CLIP-LARGO'").replaceAll("'QA-PORTAMINAS'","'QA-PORTAMINAS-CL'")
  const old=anterior(),s=sesion(raw,'QA-PORTAMINAS-CL','h3',PDF.filter(d=>!d.name.includes('CLIP'))),cat=catalogo(),{rows,same}=comparar(s,old)
  assert.equal(same,false)
  assert.deepEqual(recuento(rows),{igual:5,modificada:1,dudosa:0,nueva:1,retirada:1})
  heredar(s,old,rows,cat,APROBADO)
  assert.deepEqual(porDecidir(s).map(r=>r.name),['QA-PORTAMINAS-CL'])
  const root=s.nodes.get(s.root)
  assert.equal(sinDecidir(s,root).length,1)
  // Se guarda y se sigue otro día.
  const again=restaurar(JSON.parse(JSON.stringify(estado(s))),s.cad),[row]=porDecidir(again)
  decidir(again,row,'nuevo',cat,{options:{technicalClasses:[{id:4,label:'Escritura'}],units:[{id:1,label:'Ud'}]}})
  const top=again.nodes.get(again.root),clip=de(again,'QA-PM-CLIP-LARGO')
  assert.deepEqual([top.code,top.alta.classId,top.alta.uomId,top.tracking,top.ruta.approved,top.ruta.applied],['QA-PORTAMINAS-CL',4,1,'Por número de serie',false,null])
  assert.equal(top.description,'Art. QA-PORTAMINAS, variante QA-PORTAMINAS-CL')
  // El proceso anterior se aprovecha con las piezas de ahora; el clip nuevo queda por colocar.
  const ids=new Set(again.nodes.keys())
  assert.ok(top.ruta.operations.every(o=>[...o.materials,...o.delivered].every(x=>ids.has(x))))
  assert.equal(top.ruta.operations[1].materials.length,5)
  assert.ok(!top.ruta.operations[1].materials.includes(clip.id))
  Object.assign(clip,{action:'Proponer alta',mode:'BUY',code:'QA-PM-CLIP-LARGO'})
  const {create,pending,routes,p}=envio(again,cat)
  assert.deepEqual([create,pending,routes],[['QA-PORTAMINAS-CL','QA-PM-CLIP-LARGO'],[],[]])
  assert.deepEqual(p.articles.filter(a=>a.decision==='REUSE'&&!a.id.startsWith('mat:')).map(a=>a.productCode).sort(),['QA-LAPIZ-MINA','QA-PM-CUERPO','QA-PM-MUELLE','QA-PM-PULSADOR','QA-PM-PUNTA'])
  assert.ok(p.articles.filter(a=>a.decision==='REUSE').every(a=>a.reviewed))
})
test('una pieza compartida que cambia de forma no se da por buena sin decirlo',()=>{
  const old=anterior(),cat=catalogo(),make=()=>{const s=sesion(clipLargo(step),'QA-PORTAMINAS','h4',PDF);heredar(s,old,comparar(s,old).rows,cat,APROBADO);return s}
  let s=make()
  const clip=de(s,'QA-PM-CLIP'),[a,b]=[s.base.rows.find(r=>r.name==='QA-PM-CLIP'),s.base.rows.find(r=>r.id===s.root)]
  assert.deepEqual(a.changes,['Cambia su geometría'])
  assert.deepEqual(esperando(s,b).map(r=>r.name),['QA-PM-CLIP'])
  // Ni en bloque ni eligiéndola a mano se cuela.
  assert.ok(!fiables(s,{decide:new Set(s.nodes.keys())},conciliar(s,cat)).includes(clip))
  Object.assign(clip,{action:'Reutilizar',link:5,ack:true})
  assert.ok(envio(s,cat).pending.includes('QA-PM-CLIP'))
  assert.throws(()=>decidir(s,a,'misma',cat),/Di por qué/)
  // Si al final es el mismo artículo, el conjunto también lo es y no hay nada que crear.
  assert.deepEqual(decidir(s,a,'revision',cat),['QA-PORTAMINAS'])
  assert.deepEqual([envio(s,cat).create,envio(s,cat).pending,envio(s,cat).routes],[[],[],[]])
  // Cambiar de idea vuelve a abrir el conjunto.
  decidir(s,a,'nuevo',cat)
  assert.deepEqual(porDecidir(s).map(r=>r.name),['QA-PORTAMINAS'])
  // Con un clip nuevo, el conjunto lleva otra cosa: también hay que decidirlo.
  s=make()
  assert.deepEqual(decidir(s,s.base.rows.find(r=>r.name==='QA-PM-CLIP'),'nuevo',cat),[])
  assert.deepEqual(porDecidir(s).map(r=>r.name),['QA-PORTAMINAS'])
})
test('otro plano o una geometría sin leer también piden decidir',()=>{
  const old=anterior(),s=sesion(otraVez(step),'QA-PORTAMINAS','h5',PDF.map(d=>d.name==='QA-PM-PUNTA.pdf'?{...d,hash:'otro'}:d))
  delete de(s,'QA-PM-MUELLE').firma;delete s.cad.nodos[de(s,'QA-PM-MUELLE').id].firma
  const by=Object.fromEntries(comparar(s,old).rows.map(r=>[r.name,r.status]))
  assert.equal(by['QA-PM-PUNTA'],'modificada');assert.equal(by['QA-PM-MUELLE'],'dudosa');assert.equal(by['QA-PM-CUERPO'],'igual')
})
