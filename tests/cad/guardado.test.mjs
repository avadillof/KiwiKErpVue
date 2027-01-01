import test from 'node:test'
import assert from 'node:assert/strict'
import {arbol} from '../../src/views/Fabricacion/Cad/arbol.mjs'
import {prepare,proyecto,cantidades} from '../../src/views/Fabricacion/Cad/modelo.mjs'
import {estado,huella,restaurar,comprimir,descomprimir} from '../../src/views/Fabricacion/Cad/guardado.mjs'
const nodes=new Map([['1',{nombre:'Raíz'}],['2',{nombre:'Equipo'}],['3',{nombre:'Parte'}]])
const edges=[{p:'1',c:'2',q:1,id:'a'},{p:'2',c:'3',q:2,id:'b'}]
const cad={...arbol(nodes,edges,'1'),nodos:Object.fromEntries(nodes),enlaces:edges}
const draft=()=>({...prepare(cad,'Raíz'),ref:'Raíz',source:'r.step',stepLink:'h1',selected:'2',remote:{id:7},
  docs:[{name:'r.step',type:'step',hash:'h1',file:{},assembly:cad},{name:'p.pdf',type:'pdf',hash:'h2',file:{}}]})
const travel=v=>JSON.parse(JSON.stringify(v))
test('Lo decidido vuelve igual, con sus cantidades, y los archivos no viajan con ello',()=>{
  const s=draft()
  Object.assign(s.nodes.get('3'),{action:'Reutilizar',link:44,ack:true,reason:'Plano B',mode:'BUY',discarded:[9]})
  s.nodes.get('2').alta.values={12:'DN80'}
  s.edits['2:3']=5
  const data=estado(s)
  assert.ok(!JSON.stringify(data).includes('assembly')&&!('remote' in data)&&!('cad' in data))
  const back=restaurar(travel(data),travel(cad))
  assert.equal(huella(estado(back)),huella(data))
  const plan=proyecto(back)
  assert.equal(cantidades(plan).needs[plan.ids.get('3')],5)
  assert.equal(back.docs[0].assembly.raiz,'1')
  assert.equal(back.docs[1].assembly,undefined)
  assert.equal(back.selected,'2')
})
test('La pieza que se está editando se guarda como estaba hasta aceptarla; mirar otra no es un cambio',()=>{
  const s=draft(),before={id:'3',node:JSON.stringify(s.nodes.get('3')),edits:{}}
  const base=huella(estado(s))
  s.nodes.get('3').reason='a medias'
  s.edits['2:3']=8
  assert.equal(huella(estado(s,before)),base)
  assert.notEqual(huella(estado(s)),base)
  const other=draft();other.selected='3'
  assert.equal(huella(estado(other)),base)
})
test('Un dato que no existía al guardar se queda con su valor inicial',()=>{
  const old=travel(estado(draft()))
  for(const n of old.nodes){delete n.list;delete n.alta.uomId}
  const n=restaurar(old,travel(cad)).nodes.get('2')
  assert.equal(n.list,null)
  assert.equal(n.alta.uomId,null)
})
test('El original vuelve byte a byte',async()=>{
  const data=new Uint8Array(200000).map((_,i)=>i*7)
  const packed=await comprimir(new Blob([data]))
  assert.ok(packed.size<data.length)
  assert.deepEqual(new Uint8Array(await (await descomprimir(packed)).arrayBuffer()),data)
})
