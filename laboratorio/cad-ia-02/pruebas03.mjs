import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {existsSync} from 'node:fs'
import XLSX from 'xlsx'
import JSZip from 'jszip'
import {createHash} from 'node:crypto'
import {prepare,proyecto,excelTree} from './modelo.mjs'
import {attach} from './entrada.js'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PW_PATH||process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
process.env.CAD_PORT='4397'
const x=JSON.parse(readFileSync('../cad-ia-01/real-02/evidencia.json'))
const zip=process.env.CAD_ZIP||join(process.env.USERPROFILE,'Desktop','CAD-IA-Pruebas-AUMA-y-Valvula-203.zip')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--enable-precise-memory-info']})
let code=1
import {identificar,importar,conciliar,vacio} from './articulos.mjs'
const page=await browser.newPage({viewport:{width:1700,height:1040}})
try{
  const errors=[]
  page.on('pageerror',err=>{errors.push(err.message);console.log('Error de página',err.message)})
  page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,160))})
  const url='http://127.0.0.1:'+process.env.CAD_PORT
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
  page.setDefaultTimeout(10500)
  await import('./local.mjs')
  const click=label=>page.getByRole('button',{name:label,exact:true}).first().click()
  const main=page.locator('nav button')
  const upload=page.locator('.brand input[type=file]')
  const waitDocs=()=>page.locator('.productsR button').first().waitFor({timeout:58000})
  const first=page.waitForResponse(r=>r.url().endsWith('/simular'))
  await page.goto(url)
  const init=await (await first).json()
  await page.locator('.summary').getByText('218 uds.',{exact:true}).waitFor()
  const inspector=page.locator('.inspector')
  const supply=inspector.locator('select[aria-label="Suministro"]')
  const auma=page.locator('.bar.search button').filter({hasText:'AUMA'}).first()
  const reason=inspector.locator('label').filter({hasText:'Justificación'}).locator('input')
  const compare=async(mode,expected)=>{
    const wait=page.waitForResponse(r=>r.url().endsWith('/simular'))
    await supply.selectOption(mode)
    const result=await (await wait).json()
    assert.deepEqual(result.issues,[])
    await page.locator('.summary').getByText(expected+' uds.',{exact:true}).waitFor()
    return result.needs
  }
  await auma.click()
  await reason.fill('Decisión de prueba conservada')
  await compare('MAKE',225)
  assert.deepEqual(await compare('BUY',218),init.needs)
  const sample=prepare(x.cad,x.inventario[2].ref,true)
  const report=conciliar(sample,vacio)
  assert.ok([...report.values()].every(t=>t.state===3))
  console.log('Reales',report.size,proyecto(sample).active.size,x.cad.filas.length,x.cad.enlaces.length)
  await main.nth(2).click()
  assert.equal(await page.locator('.catalog .line').count(),report.size)
  await click('Guardar localmente')
  await reason.fill('Cambio local')
  await click('Recuperar borrador')
  assert.equal(await reason.inputValue(),'Decisión de prueba conservada')
  // Sólo en esta página aislada de prueba.
  const row={pkid:1,code:'81-R74',description:'TEST',active:true,uom:'Unidad',configuration:'C',revision:'01',
    manufacturingNature:'M',supplyStrategy:'B',technicalClassPath:'P',technicalAttributeValues:[{a:1}]}
  const data={origin:'Copia de pruebas autorizada',date:'TEST',totalElements:1,products:[row]}
  const cat=importar(data,'test')
  const test={name:row.code,unit:'Unidad',config:'C',rev:'01',classification:'P',nature:'M',supply:'B',properties:JSON.stringify(row.technicalAttributeValues),ack:true,action:'Reutilizar',link:1}
  const check=(patch,c=cat)=>identificar({...test,...patch},c)
  assert.equal(check({}).state,0)
  assert.equal(check({ack:false}).state,1)
  for(const field of ['unit','config','rev'])assert.equal(check({[field]:'X'}).state,3)
  for(const name of ['81-R741','TE 10-25','TAI 10-25'])assert.ok(!check({name,link:null}).item)
  assert.ok(!check({name:'TAI 10-25',link:null},importar({...data,products:[{...row,code:'TE 10-25'}]},'test')).item)
  const proposed={name:'81-R741',link:null,action:'Proponer alta',code:'81-R741'}
  assert.equal(check(proposed).state,3)
  assert.equal(check(proposed,importar({...data,complete:true},'test')).state,2)
  await page.locator('input[accept=".json"]').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await page.locator('.identity input[type=search]').fill('81-R74')
  await page.locator('.results button').first().click()
  await page.locator('.erpCard').getByText(/81-R74 · TEST/).waitFor()
  await main.nth(1).click()
  await page.locator('.tree .selected').first().waitFor()
  assert.deepEqual(errors,[])
  console.log('OK Chrome y pruebas aisladas')
  code=0
}catch(err){console.error(err);console.log(errors)}finally{await browser.close();process.exit(code)}
