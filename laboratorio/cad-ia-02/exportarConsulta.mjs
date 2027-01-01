import {importar} from './articulos.mjs'
// Montar únicamente en la copia de pruebas autorizada con su cliente de consulta.
// No importa axios ni configura destinos o credenciales en el laboratorio.
export async function leerCatalogo(get,origin){
  if(!['Triskelion','Copia de pruebas autorizada'].includes(origin))throw Error('Origen no autorizado')
  const products=[]
  let total
  for(let page=0; ;page++){
    const {data}=await get('/WebGetProducts',{params:{page,size:100,sort:'pkid,asc'}})
    if(!Array.isArray(data?.content)||!Number.isInteger(data.totalElements)||!data.content.length||
      data.number!==page||total!==undefined&&total!==data.totalElements)throw Error('Página vacía o catálogo modificado')
    total=data.totalElements
    for(const {pkid} of data.content){
      if(!Number.isSafeInteger(pkid)||pkid<=0)throw Error('Identificador no válido')
      const {data:p}=await get('/WebGetProduct',{params:{pkid}})
      if(p.pkid!==pkid)throw Error('Ficha diferente de la solicitada')
      const {data:boms}=await get('/WebGetProductBoms/'+pkid)
      const fields=['pkid','code','description','active','uom','technicalClassPath','technicalAttributeValues',
        'manufacturingNature','supplyStrategy','manufacturingProcessLabel']
      products.push({...Object.fromEntries(fields.map(k=>[k,p[k]])),boms})
    }
    if(data.last)break
    if(products.length>=total)throw Error('Paginación inconsistente')
  }
  const exportData={origin,date:new Date().toISOString(),products,totalElements:total,complete:false}
  importar(exportData,'')
  if(products.length!==total)throw Error('Faltan páginas')
  return exportData
}
