import {reactive,toRaw} from 'vue'
import {createUuid} from '@/libs/createUuid'
import {cadProblem,readFile,saveDossier,storeFile} from './consulta'
import {comprimir,descomprimir,estado,huella} from './guardado.mjs'
import {isStep} from './lotes.mjs'
const WAIT=1500,RETRY=15000
/**
 * Guarda solo los expedientes abiertos. Cada uno lleva en `remote` lo que KiwiKERP sabe de él; lo de aquí dentro no se ve en pantalla.
 * Las decisiones y los archivos van por separado: si un archivo no sube, las decisiones se guardan igual.
 */
export function guardador({editing,count,waiting,known=()=>true,signal}){
  const inner=new WeakMap()
  const of=s=>{
    const raw=toRaw(s)
    if(!inner.has(raw))inner.set(raw,{})
    return inner.get(raw)
  }
  const fresh=more=>({key:createUuid(),id:undefined,version:0,at:'',by:'',status:'OPEN',files:[],dirty:false,saving:false,error:'',conflict:null,sending:null,filesError:'',reading:false,...more})
  /** Ya guardado: lo que se acaba de abrir. */
  function adopt(s,head,files){
    s.remote=fresh({key:head.requestKey,id:head.id,version:head.version,at:head.updatedAt,by:head.updatedBy,status:head.status,files})
    Object.assign(of(s),{last:huella(estado(s)),cad:toRaw(s.cad),count:{total:head.total,pending:head.pending}})
  }
  function mark(s,delay=WAIT){
    if(!s||!s.cad&&!s.docs.length)return
    s.remote??=fresh()
    if(s.remote.conflict)return
    const k=of(s)
    clearTimeout(k.timer)
    k.timer=setTimeout(()=>save(s),delay)
    if(!s.remote.dirty)s.remote.dirty=!s.remote.id||huella(estado(s,editing(s)))!==k.last
  }
  /** Devuelve si todo lo decidido está ya en KiwiKERP. */
  function save(s,now=false){
    const k=of(s),r=s.remote
    clearTimeout(k.timer)
    if(!r||signal.aborted)return Promise.resolve(!r)
    if(k.busy){k.again=true;return k.busy}
    // El primer guardado espera al catálogo, para no decir que falta todo.
    if(!r.id&&!now&&waiting()){mark(s);return Promise.resolve(false)}
    return k.busy=run(s,k,r).finally(()=>{k.busy=null})
  }
  async function run(s,k,r){
    do{
      k.again=false
      if(r.conflict)return false
      const data=estado(s,editing(s)),text=huella(data)
      // Sin el catálogo leído no se sabe qué está decidido: se deja el recuento que había.
      const counted=!known()&&k.count?k.count:count(s)
      // Con los borradores recién creados, el recuento cambia al releer el catálogo aunque no se haya decidido nada más.
      const stale=r.status==='APPLIED'&&!!k.count&&(counted.total!==k.count.total||counted.pending!==k.count.pending)
      if(r.id&&text===k.last&&!stale)break
      const body={requestKey:r.key,reference:s.ref+(s.copia?' (copia)':''),configuration:s.config,revision:s.revision,sourceName:s.source,sourceHash:s.stepLink,...counted,version:r.version,state:data}
      const cad=toRaw(s.cad)
      if(cad&&k.cad!==cad)body.structure=cad
      r.saving=true
      try{
        const created=!r.id,head=await saveDossier(r.id,body)
        Object.assign(r,{id:head.id,version:head.version,at:head.updatedAt,by:head.updatedBy,status:head.status,error:''})
        // Si el primer envío se quedó sin respuesta, lo guardado puede ser aquel: se vuelve a enviar.
        if(created&&k.unsure){k.last='';k.cad=null;k.again=true}
        else {k.last=text;k.cad=cad;k.count=counted}
        k.unsure=false
      }catch(e){
        const current=e?.response?.status===409&&e.response.data?.current
        if(current&&k.unsure&&current.version===r.version+1&&k.sent===text){
          // Era nuestro: llegó, pero se perdió la respuesta.
          Object.assign(r,{version:current.version,at:current.updatedAt,by:current.updatedBy});k.last=text;k.cad=cad;k.unsure=false
          continue
        }
        if(current){r.conflict=current;return false}
        if(e?.response?.status===410){r.conflict={gone:true};return false}
        if(!e?.response){k.unsure=true;k.sent=text}
        r.error=cadProblem(e).message
        if(!signal.aborted)k.timer=setTimeout(()=>save(s),RETRY)
        return false
      }finally{r.saving=false}
    }while(k.again)
    r.dirty=false
    r.error=''
    void upload(s)
    return true
  }
  const missing=s=>s.docs.filter(d=>d.hash&&d.file&&!d.error&&!s.remote.files.includes(d.hash))
  async function upload(s){
    const k=of(s),r=s.remote
    if(k.sending||!r.id)return
    k.sending=true
    r.filesError=''
    const failed=[]
    try{
      for(let left;(left=missing(s).filter(d=>!failed.includes(d.hash))).length;){
        const d=left[0]
        r.sending={name:d.name,left:left.length}
        try{
          await storeFile(r.id,d.hash,d.name,await comprimir(d.file),signal)
          r.files.push(d.hash)
        }catch(e){
          if(signal.aborted)return
          failed.push(d.hash)
          r.filesError=e?.response?.status===413?'«'+d.name+'» es demasiado grande para guardarlo.':'No se ha podido guardar «'+d.name+'».'
        }
      }
    }finally{k.sending=false;r.sending=null}
  }
  async function bring(s,doc){
    const blob=await descomprimir(await readFile(s.remote.id,doc.hash,signal))
    return new File([blob],doc.name)
  }
  /** Los que hacen falta para trabajar: el 3D y los Excel por leer. Los demás, cuando se pidan. */
  async function recover(s){
    const r=s.remote,need=s.docs.filter(d=>!d.file&&r.files.includes(d.hash)&&(isStep(d)||d.type==='xlsx'&&!d.sheets)).sort((a,b)=>(b.hash===s.stepLink)-(a.hash===s.stepLink))
    r.reading=!!need.length
    for(const d of need){
      try{d.file=await bring(s,d)}catch{if(signal.aborted)return;r.filesError='No se ha podido recuperar «'+d.name+'».'}
      if(d.hash===s.stepLink)r.reading=false
    }
    r.reading=false
  }
  /** Queda como un expediente nuevo, con sus archivos, y el otro no se toca. */
  async function copy(s){
    for(const d of s.docs)if(!d.file&&s.remote.files.includes(d.hash))try{d.file=await bring(s,d)}catch{/* se queda solo en el otro */}
    s.remote=fresh()
    inner.delete(toRaw(s))
    return save(s,true)
  }
  const unsaved=s=>!!s.remote&&(s.remote.dirty||!s.remote.id)
  const sending=s=>!!s.remote&&!!s.remote.sending
  function stop(list){for(const s of list)clearTimeout(of(s).timer)}
  return reactive({mark,save,adopt,recover,bring,copy,unsaved,sending,stop,upload})
}
