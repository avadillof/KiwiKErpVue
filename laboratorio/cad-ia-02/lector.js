import * as X from 'xlsx'
import JSZip from 'jszip'
import {checkStep} from './seguro.mjs'
import {estructura} from './montaje.mjs'
import {readEngineeringWorkbook} from '../../src/services/Fabricacion/engineeringImport.ts'
import {excelTree} from './modelo.mjs'
import {arbol} from '../cad-ia-01/real-02/arbol.mjs'

async function workbook(buffer,ref,hash,demo){
  const zip=await JSZip.loadAsync(buffer)
  const entries=Object.values(zip.files)
  if(entries.length>500 || entries.reduce((n,f)=>n+(f._data?.uncompressedSize||0),0)>32e6)
    throw Error('Excel fuera de límites')
  const book=X.read(buffer,{type:'array',cellFormula:true,cellText:true,cellNF:true,
    ...(hash===demo.bomHash?{sheets:['203 STEP','203 usos']}:{})})
  const rows=name=>X.utils.sheet_to_json(book.Sheets[name],{header:1,blankrows:true}).slice(1)
  if(hash===demo.bomHash) {
    if(ref!==demo.step.ref) throw Error('Esta BOM corresponde a '+demo.step.ref)
    const source=rows('203 STEP')
    const links=rows('203 usos')
    if(source.length!==demo.cad.filas.length || links.length!==demo.cad.enlaces.length) throw Error('Usos incompatibles')
    return {tree:demo.cad,stepLink:demo.step.sha256,ref:demo.step.ref,note:'203 STEP y usos comprobados · 202 aislada'}
  }
  if(book.Sheets['203 STEP']){
    const nodos=new Map(),edges=[],totals=[]
    for(const [pos,level,name,q,total,,parent,p,c] of rows('203 STEP')){
      if(!/^\d+$/.test(p)||!/^\d+$/.test(c)||!name||!parent) throw Error('Definición CAD incorrecta')
      for(const [id,nombre] of [[p,parent.trim()],[c,name.trim()]]){
        if(nodos.has(id)&&nodos.get(id).nombre!==nombre) throw Error('Identidad contradictoria')
        nodos.set(id,{nombre})
      }
      edges.push({p,c,q,id:pos})
      totals.push(total)
    }
    const root=edges[0]?.p
    if(!ref || !nodos.get(root)?.nombre.includes(ref)) throw Error('La referencia indicada no figura en la raíz')
    const result=arbol(nodos,edges,root)
    if(result.filas.some((l,i)=>l.total!==totals[i])) throw Error('Totales incompatibles')
    return {tree:{...result,nodos:Object.fromEntries(nodos),enlaces:edges},ref,note:'203 STEP · posiciones Excel, sin verificar usos'}
  }
  const r=readEngineeringWorkbook(X,book)
  const issues=[...r.problems,...Object.values(r.sheets).flatMap(lines=>lines.flatMap(l=>l.issues))]
  if(issues.length) throw Error(issues.slice(0,3).join(' · '))
  const tree=r.sheets.Materiales?.length ? excelTree(r.sheets.Materiales,ref):null
  return {tree,ref,note:r.found.map(h=>h.name+' ('+h.rows+')').join(' · ')+(r.ignored.length?' · Ignoradas: '+r.ignored.join(', '):''),sheets:r.sheets}
}
self.onmessage=async({data:{file,ref,demo}})=>{
  try{
    if(file.size>35e6 || !file.size) throw Error('Tamaño admitido: 1 byte a 35 MB')
    const buffer=await file.arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),n=>n.toString(16).padStart(2,'0')).join('')
    const type=file.name.split('.').at(-1).toLowerCase()
    let info={}
    if(type==='sldasm' && file.name.includes(demo.step.ref) && ref!==demo.step.ref)
      throw Error('Ensamblaje de otra variante')
    if(type==='sldasm' && /203/.test(ref) && file.name.includes(ref.replace('203','202')))
      throw Error('La 202 necesita un expediente separado')
    if(['step','stp'].includes(type)){
      const raw=new TextDecoder('latin1').decode(buffer)
      checkStep(raw)
      try{
        const tree=estructura(raw)
        if(!tree.nodos[tree.raiz].nombre.includes(ref))throw Error('La referencia no coincide. Abre otro expediente.')
        info={tree,note:'Ocurrencias y emplazamientos STEP'}
      }catch(e){
        if(e.message.includes('expediente'))throw e
        info.note='Solo geometría · '+e.message
        info.visualOnly=true
      }
    }
    else if(type==='xlsx') info=await workbook(buffer,ref,hash,demo)
    else if(['sldasm','sldprt'].includes(type)) info.note='Inventariado · falta lector nativo autorizado. Referencias y propiedades sin verificar.'
    else if(type==='txt' || type==='csv') info.note='Texto sin interpretar · '+new TextDecoder('utf-8',{fatal:true}).decode(buffer).slice(0,400)
    else info.note='Anexo inventariado · contenido pendiente de lectura técnica'
    self.postMessage({...info,name:file.name,hash,size:file.size,type})
  }catch(e){self.postMessage({name:file.name,error:e.message})}
}
