// Lo que se envía al Back: las decisiones de Ingeniería y la estructura del diseño. Allí se valida todo; aquí no se decide nada.
import {resumir} from './aspecto.mjs'
import {alDia,componentes,propuestaDe,desglose,envio,idMateria,series,pideNaturaleza} from './ruta.mjs'
export const SEGUIMIENTO={'Por lote':'LOT','Por número de serie':'SERIAL','No aplica':'NONE'}
const DECISION={Reutilizar:'REUSE','Proponer alta':'CREATE',Excluir:'EXCLUDE'}
const text=(v,max)=>String(v??'').trim().slice(0,max)
export function propuesta(s,matches,tipo={}){
  const articles=[...s.nodes.values()].map(n=>{
    const m=matches.get(n.id)
    const wrong=m.bucket==='Conflicto'||/Incompatibilidad en/.test(m.why)
    // Ha cambiado respecto al diseño del que se parte y nadie ha dicho qué se hace: no viaja como buena.
    const open=n.variante&&!n.variante.decision&&n.action==='Reutilizar'
    const decision=n.action==='Reutilizar'&&(!n.link||wrong||open)?'PENDING':DECISION[n.action]||'PENDING'
    return {
      id:n.id,name:text(n.id===s.root?s.ref:s.cad.nodos[n.id].nombre,255),decision,mode:n.mode,reason:text(n.reason,1001),
      ...(decision==='REUSE'?{productId:n.link,productCode:m.item?.code??n.code,reviewed:!!n.ack}:{}),
      ...(decision==='PENDING'&&wrong?{conflict:(m.excluded||m.item?.code||'')+'. '+resumir('conflicto',m)}:{}),
      ...(open&&!wrong?{conflict:(m.item?.code||n.code)+'. Ha cambiado respecto al diseño anterior y falta decidir qué se hace.'}:{}),
      ...(decision==='CREATE'?{article:{code:text(n.code,100),description:text(n.description,255),technicalClassId:n.alta.classId,uomId:n.alta.uomId,
        tracking:n.mode==='PHANTOM'?'NONE':SEGUIMIENTO[n.tracking]??null,...(pideNaturaleza(n)?{nature:n.naturaleza||null}:{}),...(n.mode==='MAKE'&&series(n).serial?{serialLabels:series(n).labels}:{}),values:Object.fromEntries(Object.entries(n.alta.values).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>[k,String(v)]))}}:{}),
      // Solo en las altas: lo que ya existe tiene los suyos en Calidad.
      ...(decision==='CREATE'&&n.certificados?.length?{certificates:n.certificados.map(c=>({typeId:c.typeId,name:c.name}))}:{}),
      list:n.list,listRevision:text(n.listRevision,31)||null,
      ...(n.mode==='MAKE'&&n.sinMaterial?.trim()&&!componentes(s,n).length?{noMaterial:text(n.sinMaterial,500)}:{}),
      // Solo lo aprobado y que todavía no se ha creado. Lo demás se queda en el expediente.
      ...(n.mode==='MAKE'&&n.ruta?.approved&&!n.ruta.applied?{route:envio(n.ruta,new Set(componentes(s,n).map(c=>c.id)))}:{}),
      // Empezada y sin aprobar: el Back la cuenta entre lo que queda fuera.
      ...(n.mode==='MAKE'&&n.ruta?.operations?.length&&!n.ruta.approved&&!n.ruta.applied?{routeWaiting:true}:{})
    }
  })
  const seen=new Set(),lines=[]
  for(const l of s.cad.filas){
    const key=l.p+':'+l.c
    if(seen.has(key))continue
    seen.add(key)
    lines.push({parent:l.p,component:l.c,quantity:s.edits[key]??l.q,original:l.q})
  }
  // La materia prima que Ingeniería ha añadido no está en el diseño: es una pieza más de la propuesta y una línea de quien la gasta.
  const raw=new Map()
  for(const n of s.nodes.values())if(n.mode==='MAKE'&&n.list!=='KEEP')for(const old of n.materias||[]){
    const m=alDia(s,old),id=idMateria(m),own=propuestaDe(s,m)
    if(!raw.has(id)){
      raw.set(id,m)
      articles.push({id,name:text(m.description||m.code,255),decision:m.productId?'REUSE':'CREATE',mode:'BUY',reason:text(m.reason,1001)||'Materia prima que no está en el diseño',list:null,listRevision:null,
        ...(m.productId?{productId:m.productId,productCode:m.code,reviewed:true}:own?{article:{code:text(m.code,100),description:text(m.description,255),sheet:own.form}}:{article:{code:text(m.code,100),description:text(m.description,255),technicalClassId:m.classId??null,uomId:m.uomId??null,tracking:m.tracking??null,values:{}}})})
    }
    const key=n.id+':'+id
    if(!seen.has(key)){seen.add(key);lines.push({parent:n.id,component:id,quantity:Number(m.quantity)||0,original:null,...(desglose(m)?{note:text(desglose(m),300)}:{})})}
  }
  const source=s.docs.find(d=>d.name===s.source)
  return {reference:text(s.ref,255),configuration:text(s.config,100),revision:text(s.revision,100),sourceName:text(s.source,255),sourceHash:source?.hash||s.stepLink||null,root:s.root,
    productCategoryId:tipo.category??null,categoryId:tipo.type??null,articles,lines}
}
/** Coincidencias fiables que se pueden revisar juntas: código exacto y único, artículo activo y sin nada que no encaje. Lo dudoso va de una en una. */
export function fiables(s,plan,matches,admite=()=>true){
  return [...plan.decide].map(id=>s.nodes.get(id)).filter(n=>{
    const m=matches.get(n.id)
    return n.action==='Pendiente'&&!(n.variante&&!n.variante.decision)&&m.bucket==='Código exacto'&&m.item.active===true&&!/Incompatibilidad|duplicado/i.test(m.why)&&admite(n,m.item)
  })
}
const SUMINISTRO={MAKE:'MAKE',SUBCONTRACT:'SUBCONTRACT',BUY:'BUY',STANDARD:'BUY'}
/** Cómo se consigue según su ficha. «Fabricación o compra» no lo decide: depende del conjunto. */
export const deSuFicha=item=>item?.nature==='PHANTOM'?'PHANTOM':SUMINISTRO[item?.supply||'STANDARD']||''
/** Cómo estaba la ficha cuando se decidió, para saber después si ha cambiado. */
export const foto=item=>item?{supply:item.supply||'',classification:item.classification||'',unit:item.unit||'',tracking:item.tracking||'',nature:item.nature||'',process:item.process||'',boms:(item.bom||[]).filter(b=>b.status!=='OBSOLETE').map(b=>b.revision).sort()}:null
/** Queda elegido. Si no se había decidido cómo se consigue, manda su ficha. */
export function reutilizar(n,item,reason,seen=!!reason){
  Object.assign(n,{link:item.id,code:item.code,action:'Reutilizar',revision:''})
  if(reason)n.reason=reason
  if(seen)n.ack=true
  if(n.mode==='UNKNOWN'&&item.nature!=='PHANTOM')n.mode=deSuFicha(item)||n.mode
  n.foto=foto(item)
  if(n.group&&n.mode==='MAKE'&&item.nature==='PHANTOM')n.mode='PHANTOM'
}
