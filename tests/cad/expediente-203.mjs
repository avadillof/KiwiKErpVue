import {createServer} from 'vite'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../..',import.meta.url))
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PW_PATH||'playwright')
const zip=process.env.CAD_ZIP
assert(zip&&process.env.TEST_CATALOG,'Indicar CAD_ZIP y TEST_CATALOG de una copia local autorizada')
const products=JSON.parse(readFileSync(process.env.TEST_CATALOG)).products
const app=`
import {createApp} from 'vue'
import {createRouter,createMemoryHistory} from 'vue-router'
import {createPinia} from 'pinia'
import PrimeVue from 'primevue/config'
import axios from 'axios'
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";
import Cad from '/src/views/Fabricacion/Cad/AsistenteCad.vue'
const app=createApp(Cad)
app.use(createPinia()).use(PrimeVue)
const auth=useAuthStore()
const permissions=useSecurityStore()
permissions.admin=true
auth.isAuthenticated=true
auth.portalSession='session-test'
window.logoutCad=()=>auth.portalSession=''
window.reads=[]
axios.defaults.adapter=async req=>{
  // Lo único que puede enviar es la vista previa, que no escribe.
  const preview=req.method==='post'&&req.url.endsWith('/WebManufacturingCad/proposals/preview')
  if(!preview&&(req.method!=='get'||req.data)||req.headers['X-Portal-Session']!=='session-test')throw Error('Petición inesperada')
  const url=new URL(req.url,location.origin)
  window.reads.push(url.pathname)
  if(url.pathname.endsWith('/WebManufacturingCad/access'))return {data:location.search!=='?disabled'}
  if(url.pathname.endsWith('/WebManufacturingCad/coverage'))return {data:{total:window.rows.length,active:window.rows.length,deleted:[]}}
  if(url.pathname.endsWith('/WebManufacturingCad/options'))return {data:{technicalClasses:[],technicalAttributes:[],units:[],productCategories:[],categoryTypes:[]}}
  if(preview||url.pathname.endsWith('/WebManufacturingCad/proposals'))throw Error('Sin Back en esta prueba')
  if(!url.pathname.endsWith('/WebManufacturingCad/catalog'))throw Error('Destino incorrecto')
  const page=req.params.page
  const rows=window.rows
  return {data:{page,totalElements:rows.length,products:rows.slice(page*100,page*100+100)}}
}
app.use(createRouter({history:createMemoryHistory(),routes:[{name:'Fabricacion',path:'/',component:{render:()=>null}}]}))
app.mount('#app')
`
const server=await createServer({root,logLevel:'error',optimizeDeps:{noDiscovery:true,include:['vue','pinia','vue-router','axios','primevue/config','primevue/button','primevue/dialog','primevue/tag','jszip','three','xlsx']},server:{host:'127.0.0.1',port:4419,strictPort:true},plugins:[{
  name:'cad-local-fixture',enforce:'pre',
  resolveId(id){if(id==='/cad-test.js')return '/cad-fixture.js'},
  load(id){if(id==='/cad-fixture.js')return app},
  configureServer(server){
    server.middlewares.use((request,response,next)=>{
      if(request.url?.startsWith('/cad-test.html')){
        response.setHeader('content-type','text/html')
        response.end('<!doctype html><meta charset=utf-8><div id="app"></div><script type=module src="/cad-test.js"></script>')
      }else next()
    })
  }
}]})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--enable-precise-memory-info']})
const page=await browser.newPage({viewport:{width:1600,height:950}})
const url='http://127.0.0.1:4419/cad-test.html'
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,125))})
page.setDefaultTimeout(27000)
page.setDefaultNavigationTimeout(90000)
try{
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4419/')?r.continue():r.abort())
  await page.addInitScript(data=>{window.rows=data},products)
  page.on('worker',w=>console.log('worker',w.url().split('/').pop()))
  await page.goto(url+'?disabled',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.reads?.length,{},{timeout:42000})
  assert.equal(await page.locator('.brand').count(),0)
  await page.goto(url,{waitUntil:'domcontentloaded'})
  const click=label=>page.getByRole('button',{name:label,exact:true}).first().click()
  const main=page.locator('nav button')
  const upload=page.locator('.brand input[type=file]')
  const waitDocs=()=>page.locator('.productsR button').first().waitFor({timeout:16000})
  const timeline={}
  await upload.waitFor({state:'attached'})
  const t=Date.now()
  await upload.setInputFiles({name:'roto.zip',mimeType:'application/zip',buffer:Buffer.from('PK')})
  await page.locator('[role=dialog] [role=status]').filter({hasText:/rechazado|inválido/i}).first().waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[role=dialog]').waitFor({state:'hidden'})
  await upload.setInputFiles(zip)
  await page.waitForTimeout(250)

  await waitDocs()
  console.log('Inventario ms',Date.now()-t)
  const entries=page.locator('.productsR button')
  console.log('Inventario',Date.now()-t,'ms')
  assert.equal(await entries.count(),2)
  assert.equal(await page.locator('.inventory>div').count(),15)

  assert.equal(await page.locator('[role=dialog] .relation').count(),1)
  await entries.first().click()
  const open=()=>click('Abrir en 3D')
  const canvas=page.locator('.view3d canvas')
  const tree=page.locator('.cad-ref')
  const ready=async()=>{
    await page.locator('.view3d strong').waitFor({timeout:105000})
    await page.waitForTimeout(500)
    console.log(await page.locator('.view3d strong').innerText(),await page.locator('.stats').textContent())
  }
  async function check(name){
    await ready()

    const stage=page.locator('.assembly.loaded')
    assert.match(await page.locator('.browser h3').innerText(),name==='valvula'?/231 posiciones/:/11 posiciones/)
    assert.match(await page.locator('.stats').textContent(),name==='valvula'?/220 de 229/:/10 de 10/)
    if(name==='valvula'){
      await page.locator('.unresolved').filter({hasText:'Sin vincular'}).click()
      assert.equal(await tree.count(),9)
      assert.equal(await page.locator('.cad-ref[data-id]').count(),0)
      await tree.first().click()
      assert.match(await page.locator('.caption').innerText(),/Sin referencia/)
      await page.locator('.unresolved').first().click()
      const pending=Number((await page.locator('.stats').textContent()).match(/sin geometría(\d+)/)[1])
      assert.equal(await tree.count(),pending)
      assert.equal(await page.locator('.cad-ref[data-id]').count(),pending)

      await click('Mostrar todo')
    }
    const box=await canvas.boundingBox()
    let picked=false
    for(const [x,y] of [[.5,.5],[.46,.53],[.58,.51],[.45,.64],[.60,.36],[.48,.33],[.4,.4]]){
      await canvas.click({position:{x:box.width*x,y:box.height*y}})
      if(await page.locator('.caption b').count() && await page.locator('.cad-ref[aria-current=true]').getAttribute('data-id')){picked=true;break}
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

    await page.keyboard.press('Escape')
    await page.locator('.view3d').waitFor({state:'detached'})
  }
  const aumaStart=Date.now()
  await open()
  await check('auma')
  await click('Revisar paquete')
  await entries.nth(1).click()

  await open()
  const cancelStart=Date.now()
  await click('Cancelar lectura')
  console.log('Cancelar hasta interfaz disponible',Date.now()-cancelStart,'ms')
  assert.equal(await page.locator('.view3d strong').count(),0)
  const valveStart=Date.now()
  await click('Recargar montaje')
  await check('valvula')

  await main.nth(1).click()
  await click('Lista')

  console.log('Catálogo',await page.locator('.compare03').innerText())
  assert.equal(await page.locator('.catalog .line').count(),86)
  assert.deepEqual(await Promise.all(['exacto','posible','conflicto','nada'].map(k=>page.locator(`.compare03 [data-state=${k}] b`).innerText().then(Number))),[53,14,5,14])
  await click('Árbol')
  const selector=page.getByRole('dialog').getByRole('combobox',{name:'Suministro'})
  const supply=async label=>{
    await click('Decidir')
    await selector.click();await page.getByRole('option',{name:label,exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:'Guardar',exact:true}).click()
  }
  await click('AUMA')
  assert.match(await page.locator('.picked-piece .how').innerText(),/Comprado/)
  const summary=page.locator('.summary')
  assert.match(await summary.innerText(),/218\s*piezas por unidad/)
  for(const step of [2,3,1])await main.nth(step).click()
  await click('AUMA')
  await supply('Comprado')
  await page.waitForTimeout(300)
  const initial=await page.locator('.summary').innerText()
  console.log(initial)
  await supply('Fabricado')
  await page.waitForTimeout(130)
  const after=await page.locator('.summary').innerText()
  assert.match(after,/225 uds/)
  assert.notEqual(after,initial)
  await supply('Comprado')
  await page.waitForTimeout(130)
  assert.equal(await page.locator('.summary').innerText(),initial)
  console.log('Consultas',await page.evaluate(()=>window.reads))
  await page.evaluate(()=>window.logoutCad())
  await page.locator('.brand').waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('OK Chrome CAD integrado')
}catch(e){
  console.error(e.message.slice(0,370))
  process.exitCode=1
}finally{await browser.close();await server.close()}
