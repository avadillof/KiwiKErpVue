// El expediente a medias tal como se guarda en KiwiKERP y cómo se vuelve a montar. Sin red ni pantalla: se prueba aparte.
import {prepare} from './modelo.mjs'
/** Lo decidido y los documentos, sin los archivos ni la estructura, que viajan aparte. `abierta` es la pieza que se está editando: se guarda como estaba hasta aceptarla. */
export function estado(s,abierta){
  const {cad,nodes,docs,remote,...rest}=s
  return {v:1,...rest,edits:abierta?abierta.edits:s.edits||{},altas:abierta?.altas?JSON.parse(abierta.altas):s.altas||[],
    nodes:nodes?[...nodes.values()].map(n=>n.id===abierta?.id?JSON.parse(abierta.node):n):[],
    docs:docs.map(({file,assembly,...d})=>d)}
}
/** Para saber si hay algo que guardar. Mirar otra pieza no es un cambio. */
export const huella=data=>JSON.stringify({...data,selected:undefined})
export function restaurar(state,structure){
  const {v,nodes,...rest}=state
  const base=structure?prepare(structure,rest.ref):{docs:[]}
  const s={...base,...rest}
  if(structure){
    // Lo que una versión anterior no guardaba se queda con su valor inicial.
    for(const old of nodes||[]){
      const n=base.nodes.get(old.id)
      if(n)Object.assign(n,old,{alta:{...n.alta,...old.alta}})
    }
    if(!base.nodes.has(s.selected))s.selected=s.root
    for(const d of s.docs)if(['stp','step'].includes(d.type)&&!d.part&&(s.stepLink?d.hash===s.stepLink:d.name===s.source))d.assembly=structure
  }
  return s
}
const through=(blob,stream)=>new Response(blob.stream().pipeThrough(stream)).blob()
export const comprimir=file=>through(file,new CompressionStream('gzip'))
export const descomprimir=blob=>through(blob,new DecompressionStream('gzip'))
