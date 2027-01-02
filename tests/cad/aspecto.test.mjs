import test from 'node:test'
import assert from 'node:assert/strict'
import {resumir} from '../../src/views/Fabricacion/Cad/aspecto.mjs'
test('se dice el paso que falta, no uno que ya se ha dado',()=>{
  const m={why:'Código exacto · Verificar revisión · Revisar Mina',state:3},n={action:'Pendiente',link:null,ack:false,reason:''}
  assert.equal(resumir('exacto',m,n),'Ya existe en KiwiKERP. Falta confirmar que es el mismo.')
  Object.assign(n,{action:'Reutilizar',link:7})
  assert.match(resumir('exacto',m,n),/contrastado los datos y la justificación/)
  n.ack=true
  assert.equal(resumir('exacto',m,n),'Datos contrastados. Solo falta la justificación.')
  assert.equal(resumir('confirmado',m,{...n,reason:'Plano'}),'Datos técnicos contrastados por Ingeniería.')
})
