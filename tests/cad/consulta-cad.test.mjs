import test from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {arbol} from '../../src/views/Fabricacion/Cad/arbol.mjs'
import {prepare,proyecto,cantidades} from '../../src/views/Fabricacion/Cad/modelo.mjs'
import {importar,conciliar} from '../../src/views/Fabricacion/Cad/articulos.mjs'
import {checkStep,unpack,safeName,limits,nativeHeader} from '../../src/views/Fabricacion/Cad/seguro.mjs'

const nodes=new Map([['1',{nombre:'Raíz'}],['2',{nombre:'Equipo'}],['3',{nombre:'Parte'}],['4',{nombre:'Rama'}]])
const edges=[
  {p:'1',c:'2',q:1,id:'a'},
  {p:'2',c:'3',q:2,id:'b'},
  {p:'2',c:'3',q:1,id:'c'},
  {p:'1',c:'4',q:2,id:'d'},
  {p:'4',c:'3',q:3,id:'e'}
]
const cad={...arbol(nodes,edges,'1'),nodos:Object.fromEntries(nodes),enlaces:edges}
const draft=()=>prepare(cad,'Raíz')
test('Comprado y fabricado: una definición, dos ramas y tres posiciones independientes',()=>{
  const s=draft()
  const original=JSON.stringify(s.cad)
  function simulate(mode){
    s.nodes.get('2').mode=mode
    const plan=proyecto(s)
    const result=cantidades(plan)
    assert.deepEqual(result.issues,[])
    return result.needs[plan.ids.get('3')]
  }
  assert.equal(simulate('BUY'),6)
  assert.equal(simulate('MAKE'),9)
  assert.equal(simulate('BUY'),6)
  assert.equal(JSON.stringify(s.cad),original)
})
test('Catálogos aislados, coincidencia literal y ausencia de evidencia de revisión',()=>{
  const s=draft()
  const n=s.nodes.get('3')
  const item={pkid:1,code:'R-74',description:'Artículo de prueba',active:true,boms:[{revision:'01'}]}
  const cat=importar({products:[item]},'')
  n.name='R-74'
  const exact=conciliar(s,cat).get('3')
  assert.equal(exact.item.code,n.name)
  assert.equal(exact.state,3)
  assert.equal(exact.item.rev,'')
  assert.equal(exact.item.bom[0].revision,'01')
  assert.ok(!conciliar(s,importar({products:[{...item,code:'R-741'}]},'')).get('3').item)
  assert.equal(n.link,null)
  n.name='TE 10-25'
  assert.ok(!conciliar(s,importar({products:[{...item,code:'TAI 10-25'}]},'')).get('3').item)
  assert.throws(()=>importar({products:[item,item]},''))
})
test('Nombres, contenedores y referencias STEP no fiables',async()=>{
  for(const path of ['../f.step','c:/f.step','u\\p.stp','a/./b.csv','f.bat.pdf','a.dll','l.zip','CON.txt'])
    assert.throws(()=>safeName(path))
  assert.throws(()=>nativeHeader(new Uint8Array(1024)))
  assert.throws(()=>checkStep('ISO-10303-21;DATA;'))
  assert.throws(()=>checkStep("ISO-10303-21;DATA;#2=EXTERNAL_SOURCE('x');ENDSEC;END-ISO-10303-21;"))
  async function check(buffer,rules=limits){
    const paths=[]
    for await(const file of unpack(buffer,rules))paths.push(file.path)
    return paths
  }
  for(const name of ['../no.txt','bad.exe','x.ps1.pdf','a.zip']){
    const buffer=await new JSZip().file(name,'x',{createFolders:false}).generateAsync({type:'arraybuffer'})
    await assert.rejects(check(buffer))
  }
  const bytes=await new JSZip().file('a.txt','dato').generateAsync({type:'arraybuffer'})
  assert.deepEqual(await check(bytes),['a.txt'])
  await assert.rejects(check(bytes,{...limits,one:1}))
  await assert.rejects(check(bytes.slice(0,-1)))
  const bomb=await new JSZip().file('b.txt','a'.repeat(500000)).generateAsync({type:'arraybuffer',compression:'DEFLATE'})
  await assert.rejects(check(bomb))
})
