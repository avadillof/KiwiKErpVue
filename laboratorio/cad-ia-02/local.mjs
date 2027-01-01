import {build} from 'vite'
import vue from '@vitejs/plugin-vue'
import {readFileSync, readdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {join, dirname, resolve} from 'node:path'
import {execFileSync, execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import X from 'xlsx'

const dir=dirname(fileURLToPath(import.meta.url))
const back=resolve(process.argv[2] || '../../../KiwiKERP/K_ERP_FREELANDSITE')
const src=join(back,'src/main/java')
const service=dirname(join(src,readdirSync(src,{recursive:true}).find(n=>n.endsWith('ManufacturingImportAnalysis.java'))))
const pkg=readFileSync(join(service,'ManufacturingImportAnalysis.java'),'utf8').match(/^package ([\w.]+);/m)[1]
const temp=mkdtempSync(join(tmpdir(),'kiwi-cad02-'))
process.on('exit',()=>rmSync(temp,{recursive:true,force:true}))
const jdk=join(process.env.JAVA_HOME||'C:/Program Files/Java/jdk-17','bin')
const template=readFileSync(join(dir,'Simular.java.in'),'utf8')
writeFileSync(join(temp,'Simular.java'),template.replaceAll('LAB_PACKAGE',pkg))
execFileSync(join(jdk,'javac'),['-proc:none','-encoding','UTF-8','-d',temp,'-cp',join(back,'target/classes'),
  ...['ManufacturingImportAnalysis','ManufacturingBomRules','ManufacturingMaterialNeeds'].map(n=>join(service,n+'.java')),join(temp,'Simular.java')])
const demo=join(dir,'../cad-ia-01/real-02')
const {cad,inventario}=JSON.parse(readFileSync(join(demo,'evidencia.json')))
const book=readFileSync(join(demo,'BOM.xlsx'))
const wb=X.read(book,{type:'buffer'})
const sheet=i=>X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]],{header:1}).slice(1)
assert.deepEqual(sheet(3).map(r=>[r[7],r[8],r[3],r[4],r[2].trim()]),cad.filas.map(l=>[l.p,l.c,l.q,l.total,l.nombre]))
assert.deepEqual(sheet(6).map(r=>[r[0],r[2],r[3]]),cad.enlaces.map(l=>[l.id,l.p,l.c]))
const hash=b=>createHash('sha256').update(b).digest('hex')
const evidence=JSON.parse(readFileSync(join(dir,'huellas203.json')))
assert.ok(evidence.files.some(f=>f.sha===inventario[2].sha256))
// Solo bajo petición explícita al iniciar este proceso de laboratorio en loopback.
let extract
if(process.env.CAD_CATALOG){
  const bytes=readFileSync(process.env.CAD_CATALOG)
  const {importar}=await import('./articulos.mjs')
  extract=importar(JSON.parse(bytes.toString('utf8')),hash(bytes))
  assert.equal(extract.rows.length,249)
}
const files=new Map([['/ejemplo.json',JSON.stringify({cad,evidence,extract,step:inventario[2],bomHash:hash(book)})],['/BOM.xlsx',book]])
// Archivos locales fijos. No se resuelven rutas recibidas en la petición.
const dist=join(dir,'node_modules/occt-import-js/dist')
for(const filename of ['occt-import-js.js','occt-import-js.wasm','license.occt-import-js.txt','license.occt.txt']){
  files.set('/'+filename,readFileSync(join(dist,filename)))
}
files.set('/mallar.js',readFileSync(join(dir,'mallar.js')))
files.set('/pieza.step',readFileSync(join(dir,'node_modules/occt-import-js/test/testfiles/rounded-cube/rounded-cube.step')))
const token=randomUUID()
const port=Number(process.env.CAD_PORT||4312)
const host='127.0.0.1:'+port
const result=await build({root:dir,configFile:false,plugins:[vue()],define:{__LAB_TOKEN__:JSON.stringify(token)},
  build:{write:false,reportCompressedSize:false,chunkSizeWarningLimit:1700}})
for(const item of result.output) files.set('/'+item.fileName,item.code??item.source)

async function simulate(req){
  let raw=''
  for await (const chunk of req) {
    raw+=chunk.toString('ascii')
    if(raw.length>400000) throw Error('Vista demasiado grande')
  }
  const lines=JSON.parse(raw)
  if(!Array.isArray(lines)||!lines.length||lines.length>5000) throw Error('Tamaño incorrecto')
  const definitions=new Map()
  const input=lines.map(([id,mode,code,parent,q,rev],i)=>{
    if(!Number.isSafeInteger(id) || id<1 || (i>0 && (!definitions.has(parent)||id===1||id===parent)) ||
      (definitions.has(id)?definitions.get(id)!==mode+'|'+code:id!==definitions.size+1) ||
      !['PHANTOM','BUY','SUBCONTRACT','MAKE'].includes(mode) ||
      !/^[A-Z0-9._+ -]{1,60}$/.test(code)||!Number.isSafeInteger(parent)||parent<0||
      (i===0)!==(parent===0)||!Number.isSafeInteger(q)||q<=0||!/^[A-Z0-9._-]{1,20}$/.test(rev)) throw Error('Datos inválidos')
    definitions.set(id,mode+'|'+code)
    return [id,mode,code,parent,q,rev].join('\t')
  }).join('\n')
  const cp=temp+(process.platform==='win32'?';':':')+join(back,'target/classes')
  const run=promisify(execFile)(join(jdk,'java'),['-Xmx96m','-Dfile.encoding=UTF-8','-cp',cp,pkg+'.Simular'],{timeout:8000,windowsHide:true})
  run.child.stdin.on('error',()=>{})
  run.child.stdin.end(input)
  const {stdout}=await run
  const needs={},issues=[]
  for(const s of stdout.trim().split(/\r?\n/).filter(Boolean)){
    if(s.startsWith('!')) issues.push(s.slice(1))
    else {
      const [id,n]=s.split('\t')
      needs[id]=Number(n)
    }
  }
  return JSON.stringify({needs,issues})
}
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.headers.host!==host || req.headers['sec-fetch-site']==='cross-site') return res.writeHead(403).end()
  const path=req.url==='/'?'/index.html':req.url
  // Solo el worker de Open CASCADE necesita los enlaces dinámicos de Emscripten.
  // El documento Vue mantiene su CSP sin eval y este contexto solo accede al motor local.
  if(path==='/mallar.js') res.setHeader('Content-Security-Policy',
    "default-src 'none'; script-src http://"+host+"/occt-import-js.js 'unsafe-eval'; connect-src http://"+host+"/occt-import-js.wasm")
  if(path==='/favicon.ico') return res.writeHead(204).end()
  if(req.method==='GET' && files.has(path)) {
    const types={step:'application/step',wasm:'application/wasm',txt:'text/plain; charset=utf-8',html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
    return res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]||'application/octet-stream'}).end(files.get(path))
  }
  if(req.method==='POST' && path==='/simular' && req.headers.origin==='http://'+host && req.headers['x-lab']===token){
    try{
      const data=await simulate(req)
      return res.writeHead(200,{'Content-Type':'application/json'}).end(data)
    } catch(e) {
      console.error(e.stderr?.slice(0,600)||e.message)
      return res.writeHead(422).end('Revisar datos del borrador')
    }
  }
  res.writeHead(404).end()
})
server.listen(port,'127.0.0.1',()=>{
  console.log('KiwiKERP · http://'+host)
  if(process.env.CAD_OPEN==='1' && process.platform==='win32')
    execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://'+host+'/'],{windowsHide:true},err=>{
      if(err) console.log('Abre la dirección indicada en Chrome o Edge.')
    })
})
process.on('SIGINT',()=>process.exit(0))
