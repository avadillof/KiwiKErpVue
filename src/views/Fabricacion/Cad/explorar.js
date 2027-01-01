import {nativeHeader,unpack,safeName,limits,checkStep} from './seguro.mjs'
import {estructura} from './montaje.mjs'

const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
function inspect(data){
  const source=new TextDecoder('latin1').decode(data)
  checkStep(source)
  try{
    const cad=estructura(source.trim())
    return {cad,title:cad.nodos[cad.raiz].nombre,note:cad.enlaces.length+' usos STEP · '+cad.terminales+' terminales'}
  }catch(e){
    return {note:'Solo geometría · estructura pendiente: '+e.message}
  }
}
async function scan(path,bytes){
  const type=safeName(path)
  if(bytes.length>limits.one||!bytes.length)throw Error('Tamaño de documento incorrecto')
  const name=path.split('/').pop()
  const hash=await sha(bytes)
  // El original viaja con su inventario: se guarda con el expediente para poder retomarlo.
  const doc={path,name,type,hash,size:bytes.length,note:'Anexo pasivo · contenido sin ejecutar',file:new File([bytes],name)}
  const head=new TextDecoder('latin1').decode(bytes.subarray(0,100))
  if(/^MZ|^#!|^\s*<(?:script|html|svg|!doctype)/i.test(head))throw Error('Contenido no admitido')
  if(['step','stp'].includes(type)){
    Object.assign(doc,inspect(bytes))
  }else if(type==='xlsx'){
    // El lector de Ingeniería lo abrirá en otra tarea aislada tras la selección.
    if(!head.startsWith('PK'))throw Error('Excel inválido')
    doc.note='Libro · verificar estructura y revisión al incorporar'
  }else if(type.startsWith('sld')){
    nativeHeader(bytes)
    doc.note='Nativo inventariado · propiedades, configuración y referencias sin verificar'
  }else if(['jpg','jpeg','png','pdf'].includes(type)){
    if(type==='pdf'?!head.startsWith('%PDF-'):type==='png'?!head.startsWith('\x89PNG\r\n\x1a\n'):!head.startsWith('\xff\xd8'))
      throw Error('Extensión y cabecera incompatibles')
  }else if(['txt','csv'].includes(type)){
    doc.note=new TextDecoder().decode(bytes.subarray(0,340))
  }
  return doc
}
self.onmessage=async({data:{files}})=>{
  try{
    if(files.length>limits.entries||files.reduce((t,f)=>t+f.size,0)>limits.packed)throw Error('Paquete fuera de límites')
    const docs=[]
    let total=0
    async function add(path,bytes){
      total+=bytes.length
      if(docs.length>=limits.entries||total>limits.all) throw Error('Demasiados documentos o volumen excesivo')
      self.postMessage({progress:path})
      docs.push(await scan(path,bytes))
    }
    for(const f of files){
      if(!f.size || !/[.]zip$/i.test(f.name)&&f.size>limits.one)throw Error('Archivo vacío o excesivo')
      const data=await f.arrayBuffer()
      if(/[.]zip$/i.test(f.name)){
        const container=await sha(data)
        for await(const {path,bytes} of unpack(data)){
          await add(path,bytes)
          docs.at(-1).zipHash=container
        }
      }else await add(f.name,new Uint8Array(data))
    }
    self.postMessage({docs})
  }catch(e){self.postMessage({error:e.message})}
}
