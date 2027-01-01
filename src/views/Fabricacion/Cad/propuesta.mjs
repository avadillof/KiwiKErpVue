// Lo que se envía al Back: las decisiones de Ingeniería y la estructura del diseño. Allí se valida todo; aquí no se decide nada.
import {resumir} from './aspecto.mjs'
export const SEGUIMIENTO={'Por lote':'LOT','Por número de serie':'SERIAL','No aplica':'NONE'}
const DECISION={Reutilizar:'REUSE','Proponer alta':'CREATE',Excluir:'EXCLUDE'}
const text=(v,max)=>String(v??'').trim().slice(0,max)
export function propuesta(s,matches,tipo={}){
  const articles=[...s.nodes.values()].map(n=>{
    const m=matches.get(n.id)
    const wrong=m.bucket==='Conflicto'||/Incompatibilidad en/.test(m.why)
    const decision=n.action==='Reutilizar'&&(!n.link||wrong)?'PENDING':DECISION[n.action]||'PENDING'
    return {
      id:n.id,name:text(n.id===s.root?s.ref:s.cad.nodos[n.id].nombre,255),decision,mode:n.mode,reason:text(n.reason,1001),
      ...(decision==='REUSE'?{productId:n.link,productCode:m.item?.code??n.code,reviewed:!!n.ack}:{}),
      ...(decision==='PENDING'&&wrong?{conflict:(m.excluded||m.item?.code||'')+'. '+resumir('conflicto',m)}:{}),
      ...(decision==='CREATE'?{article:{code:text(n.code,100),description:text(n.description,255),technicalClassId:n.alta.classId,uomId:n.alta.uomId,
        tracking:n.mode==='PHANTOM'?'NONE':SEGUIMIENTO[n.tracking]??null,values:Object.fromEntries(Object.entries(n.alta.values).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>[k,String(v)]))}}:{}),
      list:n.list,listRevision:text(n.listRevision,31)||null
    }
  })
  const seen=new Set(),lines=[]
  for(const l of s.cad.filas){
    const key=l.p+':'+l.c
    if(seen.has(key))continue
    seen.add(key)
    lines.push({parent:l.p,component:l.c,quantity:s.edits[key]??l.q,original:l.q})
  }
  const source=s.docs.find(d=>d.name===s.source)
  return {reference:text(s.ref,255),configuration:text(s.config,100),revision:text(s.revision,100),sourceName:text(s.source,255),sourceHash:source?.hash||s.stepLink||null,root:s.root,
    productCategoryId:tipo.category??null,categoryId:tipo.type??null,articles,lines}
}
/** Coincidencias fiables que se pueden revisar juntas: código exacto y único, artículo activo y sin nada que no encaje. Lo dudoso va de una en una. */
export function fiables(s,plan,matches,admite=()=>true){
  return [...plan.decide].map(id=>s.nodes.get(id)).filter(n=>{
    const m=matches.get(n.id)
    return n.action==='Pendiente'&&m.bucket==='Código exacto'&&m.item.active===true&&!/Incompatibilidad|duplicado/i.test(m.why)&&admite(n,m.item)
  })
}
/** Queda elegido. Si no se había decidido cómo se consigue, manda su ficha. */
export function reutilizar(n,item,reason){
  Object.assign(n,{link:item.id,code:item.code,action:'Reutilizar',revision:''})
  if(reason)Object.assign(n,{reason,ack:true})
  if(n.mode==='UNKNOWN'&&['BUY','MAKE','SUBCONTRACT'].includes(item.supply))n.mode=item.supply
  if(n.group&&n.mode==='MAKE'&&item.nature==='PHANTOM')n.mode='PHANTOM'
}
