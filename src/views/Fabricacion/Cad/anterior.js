import {openDossier,readFile} from './consulta'
import {descomprimir,restaurar} from './guardado.mjs'
const firmadas=cad=>Object.values(cad.nodos).some(n=>n.firma)
/** La forma de cada pieza, para los expedientes guardados antes de que se apuntara. Solo en memoria: el expediente no cambia. */
async function firmar(cad,file){
  const buffer=await file.arrayBuffer(),worker=new Worker(new URL('./firmar.js',import.meta.url),{type:'module'})
  try{
    const found=await new Promise(ok=>{
      const timer=setTimeout(()=>ok([]),60000)
      worker.onerror=()=>{clearTimeout(timer);ok([])}
      worker.onmessage=({data})=>{clearTimeout(timer);ok(data)}
      worker.postMessage({buffer,cad:JSON.parse(JSON.stringify({filas:cad.filas.map(f=>({p:f.p})),nodos:cad.nodos}))},[buffer])
    })
    for(const [id,f] of found)cad.nodos[id].firma=f
  }finally{worker.terminate()}
}
/** Un expediente anterior, para compararlo. Solo se lee. */
export async function leerAnterior(row,signal){
  const {structure,state,files,...head}=await openDossier(row.id,signal)
  if(!structure)throw Error('Ese expediente no tiene la estructura de un conjunto: no se puede comparar.')
  const old=restaurar(state,structure)
  if(!firmadas(old.cad)&&old.stepLink&&files.includes(old.stepLink))try{await firmar(old.cad,await descomprimir(await readFile(row.id,old.stepLink,signal)))}catch{/* se dirá que no se ha podido comprobar */}
  return {old,head}
}
export async function prepararActual(s){
  const doc=s.docs.find(d=>d.hash===s.stepLink&&d.file)
  if(!firmadas(s.cad)&&doc)try{await firmar(s.cad,doc.file)}catch{/* igual */}
}
