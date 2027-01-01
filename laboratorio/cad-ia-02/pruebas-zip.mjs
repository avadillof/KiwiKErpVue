import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {unpack,safeName,limits} from './seguro.mjs'
import {clasificar} from './lotes.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {estructura} from './montaje.mjs'
const source=process.env.CAD_ZIP||'C:/Users/comer/Desktop/CAD-IA-Pruebas-AUMA-y-Valvula-203.zip'
const buffer=readFileSync(source)
const demo=JSON.parse(readFileSync('../cad-ia-01/real-02/evidencia.json'))
const prior={label:'203 · Caso AUMA',stepLink:demo.inventario[2].sha256,cad:demo.cad,docs:[{hash:demo.inventario[2].sha256,type:'step'}]}
const hash=b=>createHash('sha256').update(b).digest('hex')
const standalone=[]
async function inspect(data){
  const files=[]
  for await (const {path,bytes} of unpack(data)){
    const name=path.split('/').pop(),type=name.split('.').at(-1).toLowerCase()
    const cad=/^st(e)?p$/i.test(type)?estructura(new TextDecoder('latin1').decode(bytes)):null
    const d={name,type,hash:hash(bytes),path,size:bytes.length,cad,title:cad?.nodos[cad.raiz].nombre}
    if(type==='sldprt')standalone.push({name,bytes})
    files.push(d)
  }
  return files
}
const bounded=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
const data=await inspect(bounded(buffer))
const r=clasificar(data,[prior])
assert.equal(data.length,15)
assert.equal(r.products.length,2)
assert.equal(r.suggestions.length,1)
assert.equal(r.products.find(p=>p.existing).old,prior)
assert.equal(r.docs.filter(d=>!d.binding).length,0)
assert.deepEqual(r.products.map(p=>p.docs.length).sort((a,b)=>a-b),[5,10])
console.log('Real',r.products.map(p=>[p.code,p.docs.length,p.missing]))
async function fixture(rows,tune=x=>x){
  const z=new JSZip()
  for(const [name,value] of rows)z.file(name,value,{createFolders:false})
  const bytes=await z.generateAsync({type:'uint8array',compression:'DEFLATE'})
  return tune(bytes)
}
const orig=standalone[0]
const orphan=await fixture([['otras/notas.txt','Anexo ajeno']])
const extra=clasificar([...data,...await inspect(orphan.buffer)],[prior])
assert.equal(extra.docs.filter(d=>!d.binding).length,1)
assert.equal(extra.docs.at(-1).warning,'Sin vincular')
const repeated=await fixture([['catalogo/repetida.sldprt',orig.bytes]])
assert.equal(clasificar([...data,...await inspect(repeated.buffer)],[prior]).docs.at(-1).repeat,data.find(d=>d.name===orig.name).path)
const partial=await fixture([['principal.sldasm','INCOMPLETO'],['adjuntos/x.pdf','%PDF-1.6']])
const incomplete=clasificar(await inspect(partial.buffer))
assert.equal(incomplete.products.length,1)
assert(incomplete.products[0].missing.length)
const versions=await fixture([['A/LAB rev.1.sldprt','pieza v1'],['B/LAB rev.2.sldprt','pieza v2']])
assert(clasificar(await inspect(versions.buffer)).docs.every(d=>!d.binding&&/Versiones/.test(d.warning)))
const variant=clasificar([data.find(d=>d.cad),{...data.find(d=>d.cad),hash:'otra'}])
assert.equal(variant.products.length,2)
const malformed=['../x.txt','..\\x.txt','X:/x.txt','/x.pdf','ev.exe','x.html','NUL.bin','con.txt','./a.txt','a//j.txt','a.zip','x.exe.pdf','x.txt:foo','//servidor/a.pdf']
for(const path of malformed)assert.throws(()=>safeName(path))
async function reject(zip,rules=limits){
  await assert.rejects(async()=>{for await(const d of unpack(zip.buffer,rules))assert.fail('Documento inseguro aceptado')},e=>!e.message.includes('inseguro aceptado'))
}
await reject(await fixture([['a.txt','a'.repeat(500000)]]))
await reject(await fixture([['dir/../a.txt','x']]))
await reject(await fixture([['a.txt','hello'],['A.txt','hello']]))
await reject(await fixture([['a.txt','hello'],['b.txt','hello']]),{...limits,entries:1})
await reject(await fixture([['a.txt','hello'],['b.txt','hello']]),{...limits,all:7})
await reject(await fixture([['a.txt','hello']],b=>{b[0]=0;return b}))
await reject(await fixture([['a.txt','hello']],b=>{b[35]^=1;return b}))
console.log('OK · huellas, anexo, repetida, incompleto, revisión, ambigüedad y ZIP hostil')
