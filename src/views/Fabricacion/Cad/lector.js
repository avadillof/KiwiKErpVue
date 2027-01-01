import * as X from 'xlsx'
import JSZip from 'jszip'
import {nativeHeader,checkStep,safeName} from './seguro.mjs'
import {estructura} from './montaje.mjs'
import {readEngineeringWorkbook} from '../../../services/Fabricacion/engineeringImport.ts'
import {excelTree} from './modelo.mjs'
import {arbol} from './arbol.mjs'
import {esPieza} from './lotes.mjs'

async function workbook(buffer,ref,hash){
  const zip=await JSZip.loadAsync(buffer)
  for(const entry of Object.values(zip.files)){
    if(entry.dir)continue
    if(entry.unsafeOriginalName!==entry.name||entry.name.split('/').includes('..')||
       /(?:vbaProject|activeX|embeddings|externalLinks|macrosheets|[.]bin$)/i.test(entry.name))throw Error('Contenido activo en libro')
  }
  const entries=Object.values(zip.files)
  if(entries.length>500 || entries.reduce((n,f)=>n+(f._data?.uncompressedSize||0),0)>32e6)
    throw Error('Excel fuera de límites')
  const book=X.read(buffer,{type:'array',cellFormula:true,cellText:true,cellNF:true,
  })
  const rows=name=>X.utils.sheet_to_json(book.Sheets[name],{header:1,blankrows:true}).slice(1)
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
self.onmessage=async({data:{file,ref}})=>{
  try{
    if(file.size>35e6 || !file.size) throw Error('Tamaño admitido: 1 byte a 35 MB')
    const buffer=await file.arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),n=>n.toString(16).padStart(2,'0')).join('')
    const type=file.name.split('.').at(-1).toLowerCase()
    if(['sldasm','sldprt','slddrw'].includes(type)) nativeHeader(new Uint8Array(buffer))
    if(!['step','stp','xlsx','sldasm','sldprt','slddrw'].includes(type))throw Error('Incorpora anexos por el inventario de archivos.')
    let info={}
    safeName(file.name)
    if(['step','stp'].includes(type)){
      const raw=new TextDecoder('latin1').decode(buffer)
      checkStep(raw)
      try{
        const tree=estructura(raw)
        const name=tree.nodos[tree.raiz].nombre
        // Una pieza suelta no es otra estructura: al incorporarla se comprueba que figura en el conjunto.
        if(!name.includes(ref)&&esPieza(tree))info={part:name,note:'Pieza · geometría individual'}
        else if(!name.includes(ref))throw Error('La referencia no coincide. Abre otro expediente.')
        else info={tree,note:'Ocurrencias y emplazamientos STEP'}
      }catch(e){
        if(e.message.includes('expediente'))throw e
        info.note='Solo geometría · '+e.message
        info.visualOnly=true
      }
    }
    else if(type==='xlsx') info=await workbook(buffer,ref,hash)
    else if(['sldasm','sldprt'].includes(type)) info.note='Inventariado · falta lector nativo autorizado. Referencias y propiedades sin verificar.'
    else if(type==='txt' || type==='csv') info.note='Texto sin interpretar · '+new TextDecoder('utf-8',{fatal:true}).decode(buffer).slice(0,400)
    else info.note='Anexo inventariado · contenido pendiente de lectura técnica'
    self.postMessage({...info,name:file.name,hash,size:file.size,type})
  }catch(e){self.postMessage({name:file.name,error:e.message})}
}
