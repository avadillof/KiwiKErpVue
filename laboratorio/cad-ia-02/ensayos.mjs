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
process.env.CAD_PORT='4396'
const x=JSON.parse(readFileSync('../cad-ia-01/real-02/evidencia.json'))
const zip=process.env.CAD_ZIP||join(process.env.USERPROFILE,'Desktop','CAD-IA-Pruebas-AUMA-y-Valvula-203.zip')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--enable-precise-memory-info']})
let code=1
// Se suman los conjuntos de trabajo de los PID del Chrome aislado.
async function monitor(){
  const session=await browser.newBrowserCDPSession()
  const {processInfo}=await session.send('SystemInfo.getProcessInfo')
  const ids=processInfo.map(p=>p.id).filter(n=>Number.isSafeInteger(n)&&n>0)
  if(process.platform!=='win32')return ()=>[]
  const script='$ids=@('+ids.join(',')+');for($k=0;$k -lt 600;$k++){ $sum=[long]0;foreach($p in $ids){try{$sum+=[System.Diagnostics.Process]::GetProcessById($p).WorkingSet64}catch{}};[Console]::WriteLine([string][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()+[char]32+$sum);Start-Sleep -Milliseconds 250}'
  const probe=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true})
  probe.stderr.on('data',d=>console.log('Monitor',d.toString().slice(0,100)))
  const samples=[]
  const reader=createInterface({input:probe.stdout})
  reader.on('line',line=>samples.push(line.trim().split(' ').map(Number)))
  await new Promise((resolve,reject)=>{
    reader.once('line',resolve)
    probe.once('exit',resolve)
    probe.once('error',reject)
    setTimeout(resolve,30000).unref()
  })
  return ()=>{probe.kill();return samples}
}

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
  const supply=inspector.locator('select').first()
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
  const total0=await page.locator('.summary').innerText()
  console.log('INICIAL',total0)
  const getSamples=await monitor()
  await page.waitForTimeout(300)
  const timeline={}
  const t=Date.now()
  await upload.setInputFiles(zip)
  await waitDocs()
  timeline.zip=[t,Date.now()]
  const entries=page.locator('.productsR button')
  console.log('Inventario',Date.now()-t,await entries.allTextContents(),await page.locator('[role=dialog] aside').allTextContents())
  assert.equal(await entries.count(),2)
  assert.equal(await page.locator('.inventory>div').count(),15)
  assert.equal(await page.locator('.inventory select').evaluateAll(l=>l.filter(s=>!s.value).length),0)
  assert.equal(await page.locator('[role=dialog] aside').count(),1)
  await entries.first().click()
  const open=()=>click('Abrir en 3D')
  const canvas=page.locator('.view3d canvas')
  const tree=page.locator('.cad-ref')
  const ready=async()=>{
    await page.locator('.view3d strong').waitFor({timeout:105000})
    await page.waitForTimeout(500)
    console.log(await page.locator('.view3d strong').innerText(),await page.locator('.stats').innerText())
  }
  async function check(name){
    await ready()
    timeline[name]=[name==='auma'?aumaStart:valveStart,Date.now()]
    const stage=page.locator('.assembly.loaded')
    const before=await page.locator('.caption b').innerText()
    assert.match(await page.locator('.browser h3').innerText(),name==='valvula'?/231 posiciones/:/11 posiciones/)
    assert.match(await page.locator('.stats').innerText(),name==='valvula'?/220 de 229/:/10 de 10/)
    if(name==='valvula'){
      await page.locator('.unresolved').filter({hasText:'Ver sin vincular'}).click()
      assert.equal(await tree.count(),9)
      assert.equal(await page.locator('.cad-ref[data-id]').count(),0)
      await tree.first().click()
      assert.match(await page.locator('.caption').innerText(),/Sin referencia/)
      await page.locator('.unresolved').first().click()
      const pending=Number((await page.locator('.stats').innerText()).match(/(\d+) nodos sin malla/)[1])
      assert.equal(await tree.count(),pending)
      assert.equal(await page.locator('.cad-ref[data-id]').count(),pending)
      console.log('Posiciones sin malla confirmada',await tree.allInnerTexts())
      await click('Mostrar todo')
    }
    const box=await canvas.boundingBox()
    let picked=false
    for(const [x,y] of [[.5,.5],[.46,.53],[.58,.51],[.45,.64],[.60,.36],[.48,.33],[.4,.4]]){
      await canvas.click({position:{x:box.width*x,y:box.height*y}})
      if(await page.locator('.caption b').innerText()!==before && await page.locator('.cad-ref[aria-current=true]').getAttribute('data-id')){picked=true;break}
    }
    assert(picked,'Pulsación 3D sin referencia')
    const row=page.locator('.cad-ref[aria-current=true]')
    console.log('Lienzo → CAD',await row.innerText())
    const other=page.locator('.cad-ref[aria-current=false][data-id]').nth(1)
    const key=await other.getAttribute('data-key')
    await other.click()
    assert.equal(await row.getAttribute('data-key'),key)
    console.log('CAD → lienzo',await page.locator('.caption').innerText())
    await click('Aislar')
    await click('Encajar selección')
    await click('Ocultar')
    await click('Mostrar')
    await click('Mostrar todo')
    await stage.screenshot({path:name+'.png',timeout:26000})
    await page.keyboard.press('Escape')
    await page.locator('.view3d').waitFor({state:'detached'})
  }
  const aumaStart=Date.now()
  await open()
  await check('auma')
  await click('Revisar paquete')
  await entries.nth(1).click()
  assert.equal(await page.locator('select[aria-label^=Destino]').inputValue(),'0')
  await open()
  const cancelStart=Date.now()
  await click('Cancelar lectura')
  console.log('Cancelar hasta interfaz disponible',Date.now()-cancelStart,'ms')
  assert.equal(await page.locator('.view3d strong').count(),0)
  const valveStart=Date.now()
  await click('Recargar montaje')
  await check('valvula')
  const samples=getSamples()
  for(const [name,[start,end]] of Object.entries(timeline)){
    const vals=samples.filter(([t])=>t>=start-250&&t<=end+50).map(([,v])=>v/1048576)
    if(!vals.length||!vals.every(Number.isFinite)){console.log(name,'sin lecturas de memoria, repetir medición');continue}
    console.log(name,'ms',end-start,'RSS MiB, inicio y pico',vals.length,Math.round(vals[0]),Math.round(Math.max(...vals)))
  }
  await main.nth(1).click()
  await auma.click()
  assert.equal(await reason.inputValue(),'Decisión de prueba conservada')
  assert.equal(await page.locator('.summary').innerText(),total0)
  assert.equal(await page.locator('.inspector select').first().inputValue(),'BUY')
  await compare('MAKE',225)
  assert.deepEqual(await compare('BUY',218),init.needs)
  await click('Revisar paquete')
  await entries.nth(1).click()
  assert.equal(await page.locator('select[aria-label^=Destino]').inputValue(),'0')
  await click('Analizar conjunto')
  await main.nth(1).click()
  await auma.click()
  assert.equal(await reason.inputValue(),'Decisión de prueba conservada')
  assert.equal(await page.locator('.summary').innerText(),total0)
  assert.deepEqual(errors,[])
  code=0
  console.log('OK · CAD-IA-02-R1')
}catch(e){
  console.log((await page.locator('body').innerText()).slice(-660))
  console.error(e)
}finally{await browser.close();process.exit(code)}
