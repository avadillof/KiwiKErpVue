import {cilindros,medidas} from './geometria.mjs'
import {isStep} from './lotes.mjs'
/** Medidas de una pieza a partir de su propio STEP, calculadas en este navegador. Un conjunto, o una pieza sin su archivo, no se mide. */
export async function medir(s,n){
  const doc=s.docs.find(d=>isStep(d)&&d.file&&d.part===n.name)||(!s.cad.filas.length?s.docs.find(d=>isStep(d)&&d.file):null)
  if(!doc)return null
  const buffer=await doc.file.arrayBuffer(),raw=new TextDecoder('latin1').decode(buffer)
  const worker=new Worker(new URL('./mallar.js',import.meta.url))
  try{
    const parts=await new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('tiempo')),60000)
      worker.onerror=()=>{clearTimeout(timer);fail(Error('lector'))}
      worker.onmessage=({data})=>{if(data.phase)return;clearTimeout(timer);data.error?fail(Error(data.error)):ok(data.parts)}
      worker.postMessage({buffer,base:new URL(import.meta.env.BASE_URL+'cad-engine/',location.origin).href},[buffer])
    })
    return {...medidas(parts),cylinders:cilindros(raw),source:doc.name}
  }catch{return null}finally{worker.terminate()}
}
