import {prepare} from './modelo.mjs'
import {piezaDe} from './lotes.mjs'

export function read(file,ref,signal){
  return new Promise(resolve=>{
    const worker=new Worker(new URL('./lector.js',import.meta.url),{type:'module'})
    const finish=data=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker.terminate()
      resolve(data)
    }
    const timer=setTimeout(()=>finish({name:file.name,error:'Lectura fuera del tiempo permitido'}),20000)
    worker.onmessage=e=>finish(e.data)
    worker.onerror=()=>finish({name:file.name,error:'No se pudo interpretar el fichero'})
    const cancel=()=>finish({name:file.name,error:'Lectura cancelada'})
    if(signal.aborted)return cancel()
    signal.addEventListener('abort',cancel,{once:true})
    worker.postMessage({file,ref})
  })
}
export function attach(s,doc){
  if(s.docs.some(x=>x.hash && x.hash===doc.hash)) return 'Documento ya incorporado'
  if(doc.part){
    const name=piezaDe(s.cad,[doc.part,doc.name])
    if(!name)return 'La pieza no figura en este conjunto. Abre otro expediente.'
    doc.part=name
  }
  if(doc.tree){
    if(doc.ref!==s.ref) return 'La variante requiere otro expediente'
    if(s.cad) {
      // La extracción y el Excel verificado remiten a la misma huella del STEP.
      if(doc.type!=='step' && doc.type!=='stp' || !s.stepLink || s.stepLink!==doc.hash)
        return 'Otra estructura requiere un expediente independiente'
      delete doc.tree
      s.docs.push(doc)
      return ''
    }
    const project=prepare(doc.tree,s.ref)
    Object.assign(s,{...project,docs:s.docs,label:s.label,config:s.config,revision:s.revision,source:doc.name,selected:project.root})
    s.stepLink=doc.stepLink
    delete doc.tree
  }
  s.docs.push(doc)
  return ''
}
