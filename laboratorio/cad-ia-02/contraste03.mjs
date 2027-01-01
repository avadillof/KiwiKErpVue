import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PW_PATH||process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--enable-precise-memory-info']})
let code=1
import {identificar,importar,conciliar,vacio} from './articulos.mjs'
const page=await browser.newPage({viewport:{width:1700,height:1040}})
try{
  const errors=[]
  page.on('pageerror',err=>{errors.push(err.message);console.log('Error de página',err.message)})
  page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,160))})
  const url='http://127.0.0.1:'+(process.env.CAD_PORT||'4315')
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
  page.setDefaultTimeout(10500)
  await page.goto(url)
  const data=await page.evaluate(async()=>await (await fetch('/ejemplo.json')).json())
  assert.equal(data.extract.rows.length,249)
  const rows=page.locator('.catalog .line')
  await rows.first().waitFor()
  assert.equal(await rows.count(),86)
  const codes=new Set()
  assert.ok(data.extract.rows.every(p=>!p.rev&&!p.config))
  for(const [i,count] of [53,14,5,14].entries()){
    const btn=page.locator('.compare03 button').nth(i)
    console.log(await btn.innerText())
    await btn.click()
    assert.equal(await rows.count(),count)
    if(i===0){
      const values=await rows.locator('span small:last-child').allTextContents()
      for(const row of values)codes.add(row.split(' · ')[0])
      assert.equal(codes.size,51)
      console.log([...codes].join(' | '))
      await rows.first().click()
      console.log((await page.locator('.erpCard').innerText()).slice(0,225))
    }
    if(i===2){
      await rows.first().click()
      assert.equal(await page.locator('.erpCard').count(),0)
    }
    if(i===1||i===2)console.log((await rows.allInnerTexts()).map(s=>s.split('\n')[2]?.split(' · ')[0]))
  }
  await page.locator('.compare03 button').last().click()
  assert.equal(await rows.count(),86)
  assert.deepEqual(errors,[])
  console.log('Chrome OK')
  code=0
}catch(err){console.error(err);console.log(errors)}finally{await browser.close();process.exit(code)}
