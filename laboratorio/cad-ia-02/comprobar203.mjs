import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {unpack,safeName,limits} from './seguro.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {situar} from './montaje.mjs'
const source=process.env.CAD_ZIP||'C:/Users/comer/Desktop/CAD-IA-Pruebas-AUMA-y-Valvula-203.zip'
const buffer=readFileSync(source)
const demo=JSON.parse(readFileSync('../cad-ia-01/real-02/evidencia.json'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const files=[]
const uses=demo.cad.enlaces.filter(l=>['284827','284829'].includes(l.id))
assert.equal(uses.length,2)
assert.equal(uses[0].c,uses[1].c)
for await(const {path,bytes} of unpack(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.length))){
  const sha=hash(bytes)
  files.push({path,sha})
  if(sha===demo.inventario[2].sha256) situar(new TextDecoder('latin1').decode(bytes),{nodos:demo.cad.nodos,enlaces:uses})
}
assert.equal(files.length,15)
assert.ok(uses.every(l=>l.matrix?.length===16))
assert.notDeepEqual(uses[0].matrix.slice(12,15),uses[1].matrix.slice(12,15))
const result={zip:hash(buffer),files,uses}
console.log(result.zip,uses.map(l=>[l.c,l.id,l.matrix.slice(12,15)]))
if(process.argv.includes('--guardar'))writeFileSync('huellas203.json',JSON.stringify(result,null,2))
else assert.deepEqual(result,JSON.parse(readFileSync('huellas203.json')))
