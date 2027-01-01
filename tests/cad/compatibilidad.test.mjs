import test from 'node:test'
import assert from 'node:assert/strict'
import {alta,clases,ficha,trabas} from '../../src/views/Fabricacion/Cad/compatibilidad.mjs'
import {strategiesFor} from '../../src/services/Productos/supplyRules.ts'

const options={
  technicalClasses:[{id:1,code:'PRODUCT',label:'Producto'},{id:2,code:'CUERPO',label:'Cuerpo mecanizado'}],
  units:[{id:10,label:'Unidad',serial:true},{id:11,label:'Kilogramo',serial:false,serialReason:'El kilogramo no admite series.'}],
  productCategories:[{id:20,label:'Almacenable',storable:true},{id:21,label:'Servicio',storable:false}]
}
const tipo={category:20,type:null},pieza=x=>({action:'Proponer alta',mode:'MAKE',tracking:'Por número de serie',...x,alta:{classId:2,uomId:10,values:{},...x?.alta}})

test('la ficha solo ofrece fabricar con clase técnica y existencias',()=>{
  const values=(c,s)=>strategiesFor(c,s).map(x=>x.value)
  assert.deepEqual(values({code:'PRODUCT'},true),['STANDARD','BUY'])
  assert.deepEqual(values({code:'CUERPO'},false),['STANDARD','BUY'])
  assert.equal(values({code:'CUERPO'},true).length,5)
})
test('QA-PM-CUERPO: fabricado, por unidad y con serie necesita clase técnica',()=>{
  assert.deepEqual(alta(pieza(),options,tipo),[])
  assert.equal(alta(pieza({alta:{classId:1}}),options,tipo)[0].field,'class')
  assert.deepEqual(clases('MAKE',options).map(c=>c.id),[2])
  assert.equal(alta(pieza({alta:{uomId:11}}),options,tipo)[0].text,'El kilogramo no admite series.')
  assert.deepEqual(alta(pieza(),options,{category:21}).map(x=>x.field),['type','tracking'])
})
test('un comprado admite la clase general; lo que falta por rellenar no es incompatible',()=>{
  assert.deepEqual(alta(pieza({mode:'BUY',tracking:'',alta:{classId:1}}),options,tipo),[])
  assert.equal(clases('BUY',options).length,2)
  assert.deepEqual(alta(pieza({tracking:'',alta:{classId:null,uomId:null}}),options,tipo),[])
})
test('al reutilizar manda la ficha',()=>{
  const item=(supply,nature='PHYSICAL')=>({code:'X',supply,nature})
  assert.match(ficha('MAKE',item('BUY')),/Compra directa/)
  assert.equal(ficha('MAKE',item('MAKE_OR_BUY')),'')
  assert.equal(ficha('BUY',item('STANDARD')),'')
  assert.ok(ficha('BUY',item('MAKE')))
  assert.ok(ficha('MAKE',item('MAKE','PHANTOM')))
  assert.ok(ficha('PHANTOM',item('MAKE')))
  assert.equal(ficha('UNKNOWN',item('BUY')),'')
  assert.deepEqual(trabas({action:'Excluir',mode:'MAKE',alta:{}},item('BUY'),options,tipo),[])
})
