import test from 'node:test'
import assert from 'node:assert/strict'
import {resumir} from '../../src/views/Fabricacion/Cad/aspecto.mjs'
test('se dice el paso que falta, no uno que ya se ha dado',()=>{
  const m={why:'Código exacto · Verificar revisión · Revisar Mina',state:3},n={action:'Pendiente',link:null,ack:false,reason:''}
  assert.equal(resumir('exacto',m,n),'Ya existe en KiwiKERP. Falta confirmar que es el mismo.')
  Object.assign(n,{action:'Reutilizar',link:7})
  assert.equal(resumir('exacto',m,n),'Elegido. Falta marcar que has contrastado los datos.')
  assert.match(resumir('posible',m,n),/contrastado los datos y la justificación/)
  n.ack=true
  assert.equal(resumir('posible',m,n),'El código no es el del diseño. Falta la justificación.')
  assert.equal(resumir('confirmado',m,{...n,reason:'Plano'}),'Datos técnicos contrastados por Ingeniería.')
})
