import assert from 'node:assert/strict'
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
process.env.CAD_PORT='4389'
const x=JSON.parse(readFileSync('../cad-ia-01/real-02/evidencia.json'))
const s=prepare(x.cad,x.inventario[2].ref,true)
const a=s.nodes.get(s.auma)
assert(a.group && a.mode==='BUY')
assert.equal(proyecto(s).lines.length,78)
assert.equal(attach(s,{tree:x.cad,ref:'202'}).length>0,true)
assert.equal(attach(s,{name:'prueba',hash:'doc'}),'')
assert.equal(s.nodes.get(s.auma),a)
assert.equal(s.cad.filas.length,88)
const data=(parent,component,quantity)=>({row:2,issues:[],data:{parent,component,quantity,revision:'01',unit:'Unidad'}})
assert.throws(()=>excelTree([data('R','X',1),data('X','R',1)],'R'))
assert.throws(()=>excelTree([data('R','X',1),data('R','X',2)],'R'))
const br=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader']})
let code=1
try{
  await import('./local.mjs')
  const page=await br.newPage({viewport:{width:1540,height:940},acceptDownloads:true})
  const errors=[]
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>errors.push(e.message))
  const url='http://127.0.0.1:'+process.env.CAD_PORT
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
  const button=label=>page.locator('button').filter({hasText:label}).first().click()
  const origin=page.locator('.tree').first()
  const output=page.locator('.tree').last()
  const mode=page.locator('.inspector select').first()
  async function change(value){
    const waiting=page.waitForResponse(r=>r.url().endsWith('/simular'))
    await mode.selectOption(value)
    const result=await waiting
    assert.equal(result.status(),200)
    const {needs,issues}=await result.json()
    assert.deepEqual(issues,[])
    console.log(value,Object.keys(needs).length,Object.values(needs).reduce((a,b)=>a+b,0))
    return needs
  }
  const first=page.waitForResponse(r=>r.url().endsWith('/simular'))
  await page.goto(url)
  const init=await (await first).json()
  assert.equal(init.needs[proyecto(s).ids.get(a.id)],1)
  assert.equal(Object.keys(init.needs).length,75)
  assert.equal(Object.values(init.needs).reduce((a,b)=>a+b,0),221)
  assert.deepEqual(init.issues,[])
  assert.equal(await origin.locator('.line').count(),89)
  assert.equal(await output.locator('.line').count(),79)
  if(process.env.CAD_SHOTS) await page.screenshot({path:'pantalla.png'})
  const terminals=x.cad.resumen.filter(item=>!item.grupo)
  assert.equal(terminals.reduce((total,t)=>total+t.total,0),225)
  const made=await change('MAKE')
  assert.equal(await output.locator('.line').count(),89)
  assert.equal(Object.keys(made).length,85)
  s.nodes.get(s.auma).mode='MAKE'
  for(const entry of x.cad.resumen) assert.equal(made[proyecto(s).ids.get(entry.id)],entry.total,entry.nombre)
  assert.equal(terminals.reduce((total,t)=>total+made[proyecto(s).ids.get(t.id)],0),225)
  const phantom=await change('PHANTOM')
  assert.equal(Object.keys(phantom).length,84)
  assert.equal(phantom[proyecto(s).ids.get(a.id)],undefined)
  for(const key of Object.keys(phantom)) assert.equal(phantom[key],made[key])
  assert.equal(await origin.locator('.line').count(),89)
  const external=await change('SUBCONTRACT')
  assert.deepEqual(external,init.needs)
  const bought=await change('BUY')
  assert.deepEqual(bought,init.needs)
  await button('Válvula')
  assert.equal(await mode.inputValue(),'MAKE')
  await change('PHANTOM')
  await button('Necesidades')
  const screws=page.locator('tbody tr').filter({hasText:'8-20'})
  console.log(await screws.allTextContents())
  assert.match((await screws.allTextContents()).join(' '),/53/)
  await button('Revisión')
  assert.equal(await page.locator('tbody tr').count(),76)
  assert.equal(await page.locator('footer button').last().isDisabled(),true)
  assert.equal(await page.locator('footer button').first().isDisabled(),true)
  await page.locator('footer input').check()
  const file=page.waitForEvent('download')
  await page.locator('footer button').first().click()
  const draft=JSON.parse(readFileSync(await (await file).path()))
  assert.equal(draft.erpWrites,0)
  assert.equal(draft.proposal.length,76)
  assert.equal(draft.proposal.find(l=>l.id===a.id).lines.length,0)
  await button('Nuevo expediente')
  const modal=page.locator('[role=dialog]')
  await modal.locator('input').first().fill(s.ref)
  await modal.locator('input[type=file]').setInputFiles(['../cad-ia-01/real-02/BOM.xlsx'])
  await modal.locator('input[type=checkbox]').check()
  await button('Leer en local')
  await page.locator('nav button').nth(1).waitFor()
  await page.waitForFunction(()=>!document.querySelectorAll('nav button')[1].disabled)
  console.log('Excel 203 aislado')
  assert.equal(await page.locator('nav button').nth(1).isEnabled(),true)
  await page.locator('.bar select').first().selectOption({index:0})
  await button('Estructuras')
  await button('Válvula')
  assert.equal(await mode.inputValue(),'PHANTOM')
  await button('Añadir documentos')
  await modal.locator('input[type=file]').setInputFiles([
    {name:'aislado.sldasm',mimeType:'application/octet-stream',buffer:Buffer.from('fixture')},
    {name:'nota.txt',mimeType:'text/plain',buffer:Buffer.from('revisión de prueba')}
  ])
  await modal.locator('input[type=checkbox]').check()
  await button('Leer en local')
  await page.getByText('nota.txt',{exact:true}).waitFor()
  await button('Estructuras')
  await button('Válvula')
  assert.equal(await mode.inputValue(),'PHANTOM')
  const wb=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([
    ['Padre','Componente','Cantidad','Unidad','Revisión'],
    ['LAB-A','LAB-B',3,'Unidad','01']
  ]),'Materiales')
  await button('Nuevo expediente')
  await modal.locator('input').first().fill('LAB-A')
  await modal.locator('input[type=file]').setInputFiles({name:'plantilla.xlsx',mimeType:'application/octet-stream',
    buffer:XLSX.write(wb,{type:'buffer',bookType:'xlsx'})})
  await modal.locator('input[type=checkbox]').check()
  await button('Leer en local')
  await page.waitForFunction(()=>!document.querySelectorAll('nav button')[1].disabled)
  await button('Estructuras')
  await page.locator('.tree .line').first().waitFor()
  assert.equal(await origin.locator('.line').count(),2)
  await button('Visor 3D')
  await button('Pieza de prueba')
  await page.locator('.view3d strong').waitFor({timeout:18000})
  console.log(await page.locator('.view3d strong').innerText())
  await button('Frontal')
  await button('Malla')
  await button('Encajar')
  if(process.env.CAD_SHOTS) await page.locator('[role=dialog]').screenshot({path:'visor.png'})
  await page.locator('[role=dialog] input[type=file]').setInputFiles({name:'pieza.sldprt',mimeType:'application/octet-stream',buffer:Buffer.from('fixture')})
  await page.locator('.view3d h2').filter({hasText:'SLDPRT'}).waitFor()
  assert.equal(await page.locator('.view3d strong').count(),0)
  await page.locator('[role=dialog] input[type=file]').setInputFiles('node_modules/occt-import-js/test/testfiles/rounded-cube/rounded-cube.step')
  await page.locator('.view3d strong').waitFor({timeout:18000})
  await page.keyboard.press('Escape')
  const archive=process.env.CAD_ZIP
  if(archive && existsSync(archive) && process.env.CAD_ZIP && createHash('sha256').update(readFileSync(archive)).digest('hex')===x.sha256){
    const zip=await JSZip.loadAsync(readFileSync(archive))
    const part=x.inventario[2]
    const bytes=await zip.file(/[.]step$/i)[0].async('nodebuffer')
    assert.equal(createHash('sha256').update(bytes).digest('hex'),part.sha256)
    await button('Nuevo expediente')
    await modal.locator('input').first().fill(s.ref)
    await modal.locator('input[type=file]').setInputFiles({name:part.archivo,mimeType:'application/octet-stream',buffer:bytes})
    await modal.locator('input[type=checkbox]').check()
    await button('Leer en local')
    await page.waitForFunction(()=>!document.querySelectorAll('nav button')[1].disabled,null,{timeout:26000})
    await button('Estructuras')
    assert.equal(await origin.locator('.line').count(),89)
    console.log('STEP real verificado')
  }
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  code=0
  console.log('OK · laboratorio local')
}catch(e){console.error(e);process.exitCode=1}
finally{await br.close();process.exit(code)}
