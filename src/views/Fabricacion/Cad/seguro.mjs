import JSZip from 'jszip'

export const allowed=new Set('sldasm sldprt slddrw step stp xlsx pdf jpg jpeg png txt csv'.split(' '))
export const limits={entries:240,packed:65e6,one:35e6,all:120e6,ratio:160}
// Los nativos OLE y los contenedores SolidWorks recientes solo se inventarían.
export function nativeHeader(bytes){
  if(bytes.length<512)throw Error('Documento nativo incompleto')
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const ole=view.getUint32(0)===0xd0cf11e0&&view.getUint32(4)===0xa1b11ae1
  const container=view.getUint32(4)===4 && view.getUint32(0)!==0
  if(!ole&&!container)throw Error('Firma nativa desconocida')
}
export function checkStep(raw){
  if(!raw.trimStart().startsWith('ISO-10303-21;')||!raw.trimEnd().endsWith('END-ISO-10303-21;'))throw Error('Cabecera o fin STEP inválidos')
  // Nunca descargar vínculos ni resolver rutas del puesto o recursos de red.
  if(/(?:^|;)\s*(?:REFERENCE|ANCHOR)\s*;|\b(?:EXTERNAL_SOURCE|DOCUMENT_FILE|EXTERNALLY_DEFINED_ITEM|DOCUMENT_REFERENCE|EXTERNALLY_DEFINED_REPRESENTATION)\s*\(|(?:file|https?|ftp):[/\\]{2}|['"](?:[A-Za-z]:[\\/]|\\\\|\.\.[\\/])/i.test(raw))throw Error('Referencias externas en STEP · revisión manual')
}
const fail=msg=>{throw Error('ZIP rechazado · '+msg)}
const check=(ok,message)=>{if(!ok)fail(message)}
export function safeName(path){
  const n=path.normalize('NFKC')
  check(n.split('/').length===path.split('/').length && !/%(?:2e|2f|5c)/i.test(n),'ruta ambigua')
  const parts=n.replace(/\/$/,'').split('/')
  check(n.length<=690 && parts.length<=30 && !/[:\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(n),'ruta insegura')
  for(const p of parts) check(!['__proto__','prototype','constructor'].includes(p.toLowerCase()) && p && p.length<245 && !/[. ]$/.test(p)&&!/^(?:con|nul|prn|aux|com\d|lpt\d)(?:\.|$)/i.test(p),'ruta no admitida')
  const name=parts.at(-1),ext=name.split('.').at(-1).toLowerCase()
  if(!n.endsWith('/'))check(name.includes('.')&&allowed.has(ext)&&!/[.](exe|com|bat|cmd|scr|vbs|ps1|lnk|dll|js|hta|msi|html|zip|jar)[.]/i.test(name),'extensión no admitida: '+name)
  return ext
}
const table=Array.from({length:256},(_,i)=>{
  let v=i
  for(let k=0;k<8;k++) v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function stream(entry,expected,crc){
  return new Promise((resolve,reject)=>{
    const dest=new Uint8Array(expected)
    let off=0,value=-1
    const input=entry.internalStream('uint8array')
    input.on('data',chunk=>{
      if(off+chunk.length>expected){
        input.pause()
        reject(Error('Descompresión mayor que el tamaño declarado'))
        return
      }
      dest.set(chunk,off)
      off+=chunk.length
      for(const b of chunk)value=table[(value^b)&255]^(value>>>8)
    })
    input.on('error',reject)
    input.on('end',()=>{
      if(off!==expected||(~value>>>0)!==crc) reject(Error('CRC o tamaño incorrecto'))
      else resolve(dest)
    })
    input.resume()
  })
}
// Comprobar el directorio sin normalizar antes de que JSZip pueda sustituir
// nombres iguales o resolver segmentos .. de forma silenciosa.
export async function* unpack(buffer,rules=limits){
  check(buffer.byteLength>=22&&buffer.byteLength<=rules.packed,'tamaño del contenedor')
  const view=new DataView(buffer)
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  const end=buffer.byteLength
  let e=end-22
  while(e>=Math.max(0,end-65557) && (u32(e)!==0x06054b50||e+22+u16(e+20)!==end)) e--
  check(e>=Math.max(0,end-65557)&&!u32(e+4)&&u16(e+8)===u16(e+10),'directorio inválido o multipartes')
  const count=u16(e+10)
  let pos=u32(e+16),sum=0
  check(count>0 && count<=rules.entries && pos+u32(e+12)===e,'número de entradas o ZIP64')
  const items=[],ranges=[],paths=new Set()
  const directory=pos
  for(let j=0;j<count;j++){
    check(pos+46<=e && u32(pos)===0x02014b50,'entrada truncada')
    const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16)
    const length=u32(pos+24),packed=u32(pos+20),k=u32(pos+42),len=u16(pos+28)
    const attrs=u32(pos+38),mode=(attrs>>>28)
    check(!(flags&~0x80e)&&[0,8].includes(method)&&!u16(pos+34),'cifrado, flags o método no admitidos')
    check((!mode||mode===4||mode===8)&&!(attrs&1024),'enlace o dispositivo')
    check(k+30<directory && u32(k)===0x04034b50 && u16(k+6)===flags && u16(k+8)===method && u16(k+26)===len,'cabecera local contradictoria')
    const offset=k+30+len+u16(k+28)
    check(offset+packed<=directory && pos+46+len<=e,'rangos incorrectos')
    if(!(flags&8))check(u32(k+14)===crc&&u32(k+18)===packed&&u32(k+22)===length,'cabeceras incoherentes')
    const name=new Uint8Array(buffer,pos+46,len)
    check(name.every((v,i)=>v===view.getUint8(k+30+i)),'ruta local distinta')
    const path=new TextDecoder('utf-8',{fatal:true}).decode(name)
    const ext=safeName(path),key=path.normalize('NFKC').toLowerCase()
    check(!paths.has(key),'ruta repetida o ambigua')
    if(mode===4 || (attrs&16))check(path.endsWith('/'),'directorio con nombre de archivo')
    paths.add(key)
    sum+=length
    check(length<=rules.one&&sum<=rules.all&&length<=Math.max(1,packed)*rules.ratio,'volumen o ratio de compresión excesivo')
    ranges.push([k,offset+packed])
    if(!path.endsWith('/'))items.push({path,ext,length,crc})
    else check(!length,'directorio con datos')
    pos+=46+len+u16(pos+30)+u16(pos+32)
  }
  for(const path of paths){
    const components=path.split('/')
    for(let i=1;i<components.length;i++)check(!paths.has(components.slice(0,i).join('/')),'archivo usado como carpeta')
  }
  check(pos===e && items.length,'directorio inconsistente o vacío')
  ranges.sort((a,b)=>a[0]-b[0])
  for(let i=1;i<ranges.length;i++)check(ranges[i][0]>=ranges[i-1][1],'bloques solapados')
  check(ranges[0]?.[0]===0,'prefijo ejecutable o datos previos')
  const zip=await JSZip.loadAsync(buffer,{createFolders:false})
  check(Object.keys(zip.files).length===count,'rutas normalizadas o repetidas')
  for(const item of items){
    const entry=zip.file(item.path)
    check(entry&&entry.unsafeOriginalName===item.path,'ruta interna ambigua')
    yield {path:item.path,bytes:await stream(entry,item.length,item.crc)}
  }
}
