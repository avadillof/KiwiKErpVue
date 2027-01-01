const base=s=>s.split('/').pop().replace(/[.][^.]+$/,'').replace(/[.]st(?:e)?p$/i,'').trim()
const norm=s=>s.normalize('NFKC').toUpperCase().trim()
const token=s=>norm(s).match(/[A-Z]{2,5}\d[A-Z]{1,5}\d{3}[A-Z]\d+[A-Z]\d+_[A-Z0-9]+/)?.[0]
const version=s=>norm(s).match(/(?:^|[\s._-])REV(?:ISION)?[\s._-]*([A-Z0-9]+)/)?.[1]||''
const stem=s=>norm(base(s)).replace(/[\s._-]+REV(?:ISION)?[\s._-]*[A-Z0-9]+$/,'')
export const isStep=d=>['stp','step'].includes(d.type)
export function clasificar(files,prior=[],last={}){
  const known=new Map()
  for(const s of prior)for(const d of s.docs)if(d.hash)known.set(d.hash,s)
  const seen=new Map(),products=[],docs=[],suggestions=[]
  for(const original of files){
    const d={...original,rev:version(original.name),binding:'',warning:'',choice:undefined}
    d.uid=d.hash+'-'+docs.length
    d.repeat=seen.get(d.hash)?.path
    docs.push(d)
    if(d.repeat){d.warning='Contenido duplicado · '+d.repeat;continue}
    seen.set(d.hash,d)
    d.original=known.get(d.hash)?.label
    if(isStep(d)){
      const name=d.title||base(d.name)
      const code=token(name)||token(d.name)||base(d.name)
      const fromName=token(d.name),fromRoot=token(name)
      if(fromName && fromRoot && fromName!==fromRoot){
        d.warning='Código de fichero diferente de la definición STEP. Revisar por separado.'
      }
      const id=d.hash
      const matches=prior.filter(s=>s.docs.some(v=>v.hash===id && !v.error) && s.cad &&
        (s.stepLink===id||s.docs.some(v=>v.hash===id&&isStep(v)&&v.name===s.source)))
      const old=matches.length===1&&!d.warning?matches[0]:null
      const reviewed=last[id]
      const product={id,name,code,step:d,rev:d.rev,old,existing:old?.label,missing:[],ambiguity:matches.length>1,docs:[]}
      d.binding=id
      d.isRoot=true
      products.push(product)
      if(reviewed?.ignore)d.binding=''
    }
  }
  function refs(product){
    const list=Object.values(product.step?.cad?.nodos||{}).map(v=>norm(v.nombre))
    return new Set(list.map(n=>n.replace(/[.]ST(E)?P$/,'')))
  }
  for(const p of products){
    const names=refs(p)
    for(const child of products){
      if(p===child)continue
      const hit=[...names].find(n=>n===stem(child.step.name)||n===norm(child.name))
      if(hit)suggestions.push({from:p.id,to:child.id,match:hit})
    }
  }
  function candidates(d){
    const id=token(d.name)
    if(id)return products.filter(p=>p.code===id)
    const key=stem(d.name)
    const main=products.filter(p=>[stem(p.step?.name||''),norm(p.name)].includes(key))
    if(main.length)return main
    const options=products.filter(p=>refs(p).has(key))
    const local=options.filter(p=>!suggestions.some(r=>r.from===p.id&&options.some(o=>o.id===r.to)))
    return local.length?local:options
  }
  for(const d of docs.filter(d=>!d.repeat&&d.type==='sldasm')){
    if(!candidates(d).length){
      const code=token(d.name)||base(d.name)
      products.push({id:d.hash,name:base(d.name),code,rev:d.rev,docs:[],missing:[],native:d})
      d.binding=d.hash
      d.isRoot=true
    }
  }
  if(!products.length){
    for(const d of docs.filter(d=>!d.repeat&&d.type==='xlsx')){
      const code=token(d.name)||base(d.name)
      products.push({id:d.hash,name:base(d.name),code,rev:d.rev,docs:[],missing:[],book:d})
      d.binding=d.hash
      d.isRoot=true
    }
  }
  for(const d of docs.filter(d=>!d.repeat&&!d.isRoot)){
    const options=candidates(d)
    if(options.length===1){
      const [p]=options
      if(d.rev && p.rev && d.rev!==p.rev)d.warning='Revisión incompatible'
      else d.binding=p.id
    }
    if(options.length>1)d.warning='Referencia ambigua · '+options.length+' conjuntos'
    if(!d.binding && !d.warning)d.warning='Sin vincular'
  }
  for(const d of docs.filter(d=>!d.repeat)){
    const conflict=docs.some(v=>!v.repeat&&v!==d&&v.type===d.type&&stem(v.name)===stem(d.name)&&v.hash!==d.hash)
    if(conflict){
      d.warning='Versiones distintas · verificar configuración y revisión'
      if(!d.isRoot)d.binding=''
    }
    if(!d.isRoot && Object.hasOwn(last,d.hash)){
      d.binding=last[d.hash].binding||''
      if(d.binding && d.warning==='Sin vincular')d.warning='Asignación revisada'
    }
    if(!d.isRoot && !d.repeat && d.rev && d.binding && products.some(p=>p.id===d.binding&&p.rev&&d.rev!==p.rev)){
      d.warning='Revisión incompatible'
      d.binding=''
    }
  }
  // Solo sugerir coincidencias explícitas; una pieza de un subconjunto
  // no se añade otra vez al producto que referencia a ese subconjunto.
  for(const p of products){
    p.docs=docs.filter(d=>d.binding===p.id&&!d.repeat)
    if(p.step && !p.step.cad)p.missing.push('Sin estructura de montaje confirmada. Vista visual independiente.')
    if(!p.step) p.missing.push('Falta una estructura interpretada. Se admite BOM o STEP posterior.')
    if(!p.docs.some(d=>d.type==='sldasm'))p.missing.push('Sin ensamblaje nativo asociado')
    if(p.step?.cad){
      const nested=suggestions.filter(v=>v.from===p.id).map(v=>products.find(u=>u.id===v.to))
      const names=new Set([p,...nested].flatMap(a=>docs.filter(d=>d.binding===a.id&&d.type==='sldprt').map(d=>stem(d.name))))
      const unresolved=p.step.cad.resumen.filter(l=>!l.grupo).map(l=>norm(l.nombre).replace(/[.]ST(E)?P$/,''))
        .filter(n=>/^[A-Z]{2,6}[-_]?\d{3,8}$/.test(n)&&!names.has(n)&&!nested.some(a=>refs(a).has(n)))
      if(unresolved.length)p.missing.push('Sin coincidencia nativa por nombre: '+[...new Set(unresolved)].join(', ')+'. Verificar en CAD.')
      const unresolvedGroups=p.step.cad.resumen.filter(l=>l.grupo && !docs.some(d=>d.type==='sldasm'&&stem(d.name)===norm(l.nombre)))
      if(unresolvedGroups.length)p.missing.push('Subconjuntos sin respaldo nativo confirmado: '+unresolvedGroups.length)
    }
  }
  return {products,docs,suggestions}
}
