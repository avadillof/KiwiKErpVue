// Cómo se enseña el resultado de la conciliación. No decide nada: las reglas están en articulos.mjs.
export const SITUACION={
  confirmado:{tone:'ok',icon:'pi pi-check-circle',badge:'pi pi-check',label:'Confirmado',help:'Artículo elegido y datos técnicos contrastados'},
  exacto:{tone:'exact',icon:'pi pi-database',label:'Código exacto',help:'Hay un artículo con el mismo código. Falta validarlo técnicamente'},
  posible:{tone:'maybe',icon:'pi pi-question-circle',badge:'pi pi-question',label:'Posible',help:'Hay un artículo que puede ser el mismo'},
  conflicto:{tone:'bad',icon:'pi pi-times-circle',badge:'pi pi-times',label:'Conflicto',help:'No es el mismo artículo, o lo decidido no lo admite su ficha'},
  alta:{tone:'fresh',icon:'pi pi-plus-circle',badge:'pi pi-plus',label:'Alta propuesta',help:'Ingeniería propone crearlo. Todavía no existe'},
  nada:{tone:'none',icon:'pi pi-minus-circle',label:'Sin identificar',help:'No hay ningún artículo con ese código en el catálogo'},
  excluido:{tone:'out',icon:'pi pi-ban',badge:'pi pi-minus',label:'Excluido',help:'Ingeniería ha decidido que no es material'}
}
/** `blocked`: lo decidido no encaja con las reglas de la ficha. */
export function situacion(n,m,blocked){
  if(n.action==='Excluir')return 'excluido'
  if(blocked)return 'conflicto'
  if(n.action==='Proponer alta')return 'alta'
  if(m.state===0)return 'confirmado'
  if(m.bucket==='Conflicto'||/Incompatibilidad en/.test(m.why))return 'conflicto'
  return m.bucket==='Código exacto'?'exacto':m.bucket==='Candidato'?'posible':'nada'
}
export const MODO={MAKE:'Fabricado',BUY:'Comprado',PHANTOM:'Fantasma',SUBCONTRACT:'Subcontratado',UNKNOWN:'Por definir'}
/** «Chavetas (CH)_CH-6-50» lleva la familia delante de la referencia. */
export function familia(name){
  const at=name.lastIndexOf(')_')
  return at<0?'':name.slice(0,at+1)
}
/** Lo que se busca de una pieza: lo mismo en los dos árboles, en el catálogo y en el panel de la derecha. */
export function coincide(n,m,state,filter,query){
  const text=query.trim().toLowerCase()
  return (!filter||state===filter)&&(!text||[n.name,n.code,n.description,m.item?.code,m.item?.description].join(' ').toLowerCase().includes(text))
}
/** El motivo, en una frase corta. El texto completo se conserva en los detalles. */
/** `n`: la pieza, para decir el paso que falta de verdad y no uno que ya se ha dado. */
export function resumir(key,m,n){
  const missing=/Verificar ([^·]+?)(?: ·|$)/.exec(m.why)?.[1],wrong=/Incompatibilidad en ([^·]+?)(?: ·|$)/.exec(m.why)?.[1]
  if(key==='excluido')return 'No es material: no entra en ninguna lista.'
  if(wrong)return 'No coincide: '+wrong+'.'
  if(key==='alta')return 'Se propone crearlo como artículo nuevo.'
  if(key==='confirmado')return 'Datos técnicos contrastados por Ingeniería.'
  if(n?.action==='Reutilizar'&&n.link&&(key==='exacto'||key==='posible')){
    const reason=!!n.reason?.trim()
    return n.ack?(reason?'Falta completar los datos técnicos.':'Datos contrastados. Solo falta la justificación.'):'Elegido. Falta marcar que has contrastado los datos'+(reason?'.':' y la justificación.')
  }
  if(key==='exacto')return 'Ya existe en KiwiKERP. Falta confirmar que es el mismo.'
  if(missing)return 'Falta validar los datos técnicos.'
  return m.why.replace(/^Descartado \S+ · /,'').replace(/ · /g,': ').replace(/\.?$/,'.')
}
