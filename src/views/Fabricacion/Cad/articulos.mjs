export const estados=['Existente','Posible coincidencia','Nuevo artículo propuesto','Pendiente']
export const colores=['#15754a','#926000','#1756ae','#b33530']
export const vacio={rows:[],complete:false,origin:'Sin catálogo verificado',hash:''}
const clean=x=>String(x??'').trim().normalize('NFC')
const known=x=>!!clean(x)&&!/^(?:UNKNOWN|ANY|NONE|N\/A|SIN VERIFICAR|\?)$/i.test(clean(x))
const key=x=>clean(x).toUpperCase()
const TRAZA={SERIAL:'Por número de serie',LOT:'Por lote',NONE:'No aplica'}
export function importar(data,hash){
  const seen=new Set()
  const rows=data.products.map(p=>{
    if(typeof p.code!=='string'||!clean(p.code)||!Number.isSafeInteger(p.pkid)||p.pkid<=0||seen.has(p.pkid))throw Error('Código ausente o identificador inválido o repetido')
    seen.add(p.pkid)
    const attrs=p.technicalAttributeValues??[]
    if(!Array.isArray(attrs)||!['configuration','revision','uom'].every(k=>p[k]==null||typeof p[k]==='string'))throw Error('Verifica las propiedades y las revisiones en texto')
    return {id:p.pkid,code:clean(p.code),description:clean(p.description),unit:clean(p.uom),
      classification:clean(p.technicalClassPath),nature:clean(p.manufacturingNature),supply:clean(p.supplyStrategy),
      attrs,config:clean(p.configuration),rev:clean(p.revision),active:p.active,
      revisions:p.revisions??[],bom:p.boms??[],process:clean(p.manufacturingProcessLabel),tracking:TRAZA[p.tracking]||'',labels:p.serialLabelMode||''}
  })
  return {origin:data.origin,date:data.date,hash,rows,coverage:data.coverage?.catalogue,deleted:new Map((data.deleted||[]).map(d=>[key(d.code),d])),complete:data.complete===true&&data.totalElements===rows.length}
}
export function referencia(n){
  const literal=clean(n.name)
  return literal.includes(')_')?literal.slice(literal.lastIndexOf(')_')+2):literal
}
const labels=['unidad','configuración','revisión','clase','naturaleza','suministro','atributos']
export function identificar(n,cat){
  const ref=referencia(n)
  const exact=cat.rows.filter(r=>r.code===ref)
  const selected=cat.rows.find(r=>r.id===n.link)
  const related=cat.rows.filter(r=>r.code!==ref&&key(r.code)===key(ref))
  const item=selected||exact[0]||related[0]
  const result=(state,why)=>({state,why,item,label:estados[state],color:colores[state]})
  if(!cat.rows.length)return result(3,'Falta el catálogo autorizado. La existencia está sin comprobar.')
  if(n.link&&!selected)return result(3,'Revisar el vínculo con el catálogo actual.')
  if(!known(ref)||/\.stp$|\.step$/i.test(ref)&&!item)return result(3,'Confirmar referencia del fichero en Ingeniería.')
  if(!item){
    if(!cat.complete)return result(3,'Sin coincidencia en la muestra parcial. Falta cobertura.')
    const gone=cat.deleted?.get(key(ref))
    if(gone)return result(3,'El código '+gone.code+' existe en KiwiKERP, pero está eliminado. No se puede repetir en un alta.')
    return result(3,'Sin código exacto. Buscar equivalencias o proponer alta.')
  }
  if(n.action==='Proponer alta')return result(3,'Hay candidato. Resolver antes del alta.')
  if(item.active!==true)return result(3,'Artículo inactivo o estado sin verificar.')
  if(exact.length>1&&!selected)return result(3,'Código duplicado en catálogo. Resolver identidad.')
  const orig=[n.unit,n.config,n.rev,n.classification,n.nature,n.supply,n.properties]
  const erp=[item.unit,item.config,item.rev,item.classification,item.nature,item.supply,item.attrs.length?JSON.stringify(item.attrs):'']
  const conflicts=labels.filter((_,i)=>known(orig[i])&&known(erp[i])&&clean(orig[i])!==clean(erp[i]))
  const missing=labels.filter((_,i)=>!known(orig[i])||!known(erp[i]))
  const reason=item.code===ref?'Código exacto':selected?'Selección manual · código diferente':'Diferencia de mayúsculas'
  if(conflicts.length)return result(3,reason+' · Incompatibilidad en '+conflicts.join(', '))
  if(!item.description)return result(3,'Falta descripción del artículo')
  // Confirmado es una decisión: este artículo, con los datos contrastados. Si el código no es el del diseño, hay que decir por qué.
  if(n.action==='Reutilizar'&&selected&&n.ack&&(clean(n.reason)||item.code===ref))return result(0,reason+' · Contrastado por Ingeniería')
  if(missing.length)return result(3,reason+' · Verificar '+missing.join(', '))
  if(item.code!==ref||!n.ack||n.action!=='Reutilizar')return result(1,reason+' · Confirmar equivalencia en Ingeniería')
  return result(0,'Código y datos técnicos compatibles revisados por Ingeniería')
}
// Reglas de revisión exclusivas del caso 203. Nunca se convierten en vínculos ERP.
function contraste(n,cat){
  const ref=referencia(n)
  const find=code=>cat.rows.find(a=>a.code===code)
  const compact=ref.split(' ')[0].split('-')
  const [family,dn,series,...suffix]=compact
  if(/^AG\d$/.test(family)&&dn==='T')return ['*AG4401FN','Agrupación lógica del cuerpo · comprobar si procede un fantasma']
  if(family==='AG'&&suffix.length){
    const code=family+(dn==='400'?'4':dn.replace(/0$/,''))+[series,...suffix].map(v=>v.replace(/0$/,'')).join('')
    if(find(code))return [code,'Código compacto de válvula · verificar plano y medidas']
  }
  if(/^TE \d+-\d+$/.test(ref)&&find(ref+'-TR'))return [ref+'-TR','Misma medida · verificar rosca completa y acabado TR']
  if(/^R-081-60-F25\+81-F10$/.test(ref))return ['R 081-F25+8:1','Reductor · comprobar relación, bridas y ejecución']
  if(ref==='AG1NY203C400T16_RR')return ['AG1NY202C400T16_RR','Variante 202 distinta de la 203',true]
  if(ref==='81-R741')return ['81-R74','El dígito final cambia la referencia',true]
  if(['CH-10-20','CH-10-30'].includes(ref))return ['CH-10-25','Longitud distinta de 25',true]
  if(ref==='CH-25-100')return ['CH-20-100','Ancho distinto de 20',true]
}
export function conciliar(s,all){
  const out=new Map()
  for(const n of s.nodes.values()){
    // Lo descartado por Ingeniería no se vuelve a proponer para esta pieza.
    const gone=n.discarded||[]
    const cat=gone.length?{...all,rows:all.rows.filter(r=>!gone.includes(r.id))}:all
    const m=identificar(n,cat)
    m.bucket='Sin resolver'
    if(m.item?.code===referencia(n))m.bucket='Código exacto'
    else if(m.item)m.bucket='Candidato'
    else if(cat.rows.length&&!n.link&&n.action==='Pendiente'){
      const [code,why,conflict]=contraste(n,cat)||[]
      const other=cat.rows.filter(a=>a.code===code)
      if(other.length===1){
        m.bucket=conflict?'Conflicto':'Candidato'
        m.why=why
        if(conflict)m.excluded=other[0].code
        else if(other[0].active===true) m.item=other[0]
        else {m.bucket='Sin resolver';m.why='Candidato inactivo. Consultar a Ingeniería.'}
      }
    }
    if(m.bucket==='Código exacto')m.why+=' · Revisar '+m.item.description
    if(gone.length&&!m.item&&!m.excluded)m.why='Descartado '+all.rows.filter(r=>gone.includes(r.id)).map(r=>r.code).join(', ')+' · Buscar otro o proponer alta.'
    if(m.excluded)m.why='Descartado '+m.excluded+' · '+m.why
    out.set(n.id,m)
  }
  return out
}
