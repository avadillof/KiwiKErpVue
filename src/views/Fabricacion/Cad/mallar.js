/* global importScripts, occtimportjs */

/**
 * Las aristas del diseño: los bordes de cada cara, no los de los triángulos con que se dibuja. Se dejan fuera las costuras de una misma cara y las uniones suaves
 * entre dos, que solo ensucian la vista.
 */
function aristas(positions,indices,faces){
  const welded=new Map(),ids=new Uint32Array(positions.length/3)
  for(let i=0;i<ids.length;i++){
    const key=Math.round(positions[3*i]*1e3)+','+Math.round(positions[3*i+1]*1e3)+','+Math.round(positions[3*i+2]*1e3)
    let id=welded.get(key)
    if(id===undefined){id=welded.size;welded.set(key,id)}
    ids[i]=id
  }
  const size=welded.size,edges=new Map()
  const face=new Int32Array(indices.length/3)
  faces.forEach((f,n)=>face.fill(n,f.first,f.last+1))
  for(let t=0;t<face.length;t++){
    const [a,b,c]=[indices[3*t],indices[3*t+1],indices[3*t+2]]
    const at=(i,k)=>positions[3*i+k]
    const u=[0,1,2].map(k=>at(b,k)-at(a,k)),v=[0,1,2].map(k=>at(c,k)-at(a,k))
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)
    if(!l)continue
    for(const [p,q] of [[a,b],[b,c],[c,a]]){
      const i=ids[p],j=ids[q]
      if(i===j)continue
      const key=i<j?i*size+j:j*size+i,known=edges.get(key)
      if(!known)edges.set(key,{p,q,f:face[t],n:n.map(x=>x/l),draw:true})
      else known.draw=known.f!==face[t]&&known.n[0]*n[0]/l+known.n[1]*n[1]/l+known.n[2]*n[2]/l<.94
    }
  }
  const out=[]
  for(const e of edges.values())if(e.draw)for(const i of [e.p,e.q])out.push(positions[3*i],positions[3*i+1],positions[3*i+2])
  return new Float32Array(out)
}

self.onmessage=async({data:{buffer:bytes,base}})=>{
  try{
    if(new URL(base).origin!==self.location.origin)throw Error('Motor 3D fuera del origen')
    importScripts(base+'occt-import-js.js')
    const messages=[]
    const occt=await occtimportjs({locateFile:()=>base+'occt-import-js.wasm',
      printErr:m=>{if(messages.length<8)messages.push(String(m).slice(0,200))},
      print:m=>{if(messages.length<8&&/ERR|WARN/i.test(m))messages.push(String(m).slice(0,200))}})
    self.postMessage({phase:'Triangulando superficies STEP…'})
    const model=occt.ReadStepFile(new Uint8Array(bytes),{
      linearUnit:'millimeter',
      linearDeflectionType:'bounding_box_ratio',linearDeflection:0.0008,angularDeflection:0.24
    })
    if(!model.success || !model.meshes.length) throw Error('El STEP no contiene una superficie legible.')
    // OCCT devuelve posiciones en el espacio del montaje.
    const parts=[],transfers=[]
    let triangles=0
    for(const [index,mesh] of model.meshes.entries()){
      const positions=new Float32Array(mesh.attributes.position.array)
      const indices=new Uint32Array(mesh.index.array)
      if(!positions.length || !indices.length)continue
      if(positions.length%3 || indices.length%3 || !positions.every(Number.isFinite)
        || indices.some(i=>i>=positions.length/3)) throw Error('Malla no válida')
      triangles+=indices.length/3
      if(triangles>1200000) throw Error('Pieza demasiado compleja para esta vista')
      const edges=aristas(positions,indices,mesh.brep_faces?.length?mesh.brep_faces:[{first:0,last:indices.length/3-1}])
      const normals=mesh.attributes.normal?.array.length===positions.length?new Float32Array(mesh.attributes.normal.array):null
      transfers.push(positions.buffer,indices.buffer,edges.buffer)
      if(normals)transfers.push(normals.buffer)
      parts.push({positions,indices,edges,normals,color:mesh.color,name:mesh.name,index})
    }
    if(!triangles) throw Error('Sin caras trianguladas')
    self.postMessage({parts,triangles,messages,root:model.root,empty:model.meshes.length-parts.length,
      bytes:transfers.reduce((sum,b)=>sum+b.byteLength,0)},transfers)
  } catch(e){ self.postMessage({error:e.message||'STEP no compatible con el lector local'}) }
}
