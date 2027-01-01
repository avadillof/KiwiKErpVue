// Lo decidido para una pieza tiene que ser algo que su ficha admita. Son las reglas del maestro de artículos; el Back las repite antes de crear nada.
import {isManufacturingStrategy,isSpecializedClass,strategyLabel} from '../../../services/Productos/supplyRules.ts'
import {SEGUIMIENTO} from './propuesta.mjs'
const ADMITE={MAKE:['MAKE','MAKE_OR_BUY'],BUY:['STANDARD','BUY','MAKE_OR_BUY'],SUBCONTRACT:['SUBCONTRACT']}
const AQUI={MAKE:'se fabrica',BUY:'se compra',SUBCONTRACT:'se subcontrata'}
/** La estrategia que llevará la ficha. Un fantasma también es de fabricación. */
export const estrategia=mode=>mode==='PHANTOM'?'MAKE':mode
/** Por qué la ficha de un artículo que ya existe no admite ese suministro. */
export function ficha(mode,item){
  if(!item||!mode||mode==='UNKNOWN')return ''
  const phantom=item.nature==='PHANTOM'
  if(phantom&&mode!=='PHANTOM')return `En su ficha ${item.code} es un conjunto fantasma. Trátalo como fantasma, cambia su ficha o elige otro artículo.`
  if(!phantom&&mode==='PHANTOM')return `En su ficha ${item.code} no es un conjunto fantasma. Cámbialo en su ficha o elige otro suministro.`
  if(phantom||ADMITE[mode].includes(item.supply||'STANDARD'))return ''
  return `Aquí ${AQUI[mode]}, pero la ficha de ${item.code} es «${strategyLabel(item.supply)}». Cambia la ficha (clase técnica y estrategia) o elige otro suministro.`
}
const de=(list,id)=>(list||[]).find(x=>x.id===id)
/** Clases que se pueden elegir con ese suministro. */
export const clases=(mode,options)=>(options?.technicalClasses||[]).filter(c=>!isManufacturingStrategy(estrategia(mode))||isSpecializedClass(c))
/** Lo que no encaja en una alta, por campo. Lo que falta por rellenar no es una incompatibilidad. */
export function alta(n,options,tipo){
  const out=[],make=isManufacturingStrategy(estrategia(n.mode)),cls=de(options?.technicalClasses,n.alta.classId),unit=de(options?.units,n.alta.uomId),category=de(options?.productCategories,tipo?.category)
  const track=n.mode==='PHANTOM'?'NONE':SEGUIMIENTO[n.tracking]
  if(make&&cls&&!isSpecializedClass(cls))out.push({field:'class',text:`La clase «${cls.label}» es general: solo admite Producto estándar y Compra directa. Para fabricarlo, elige una clase técnica.`})
  if(options&&n.alta.classId&&!cls)out.push({field:'class',text:'La clase elegida ya no existe o está inactiva. Elige otra.'})
  if(make&&category&&!category.storable)out.push({field:'type',text:`El tipo «${category.label}» no gestiona existencias: no se puede fabricar.`})
  if(['SERIAL','LOT'].includes(track)&&category&&!category.storable)out.push({field:'tracking',text:`El tipo «${category.label}» no gestiona existencias: no admite series ni lotes.`})
  else if(track==='SERIAL'&&unit&&unit.serial===false)out.push({field:'tracking',text:unit.serialReason||'Esa unidad no admite números de serie. Elige la unidad individual.'})
  return out
}
/** Motivos por los que lo decidido para una pieza no se puede validar. */
export function trabas(n,item,options,tipo){
  if(n.action==='Proponer alta')return alta(n,options,tipo)
  const text=n.action==='Reutilizar'?ficha(n.mode,item):''
  return text?[{field:'mode',text}]:[]
}
