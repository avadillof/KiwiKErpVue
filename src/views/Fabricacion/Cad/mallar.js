/* global importScripts, occtimportjs */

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
      linearDeflectionType:'bounding_box_ratio',linearDeflection:0.0015,angularDeflection:0.38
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
      transfers.push(positions.buffer,indices.buffer)
      parts.push({positions,indices,color:mesh.color,name:mesh.name,index})
    }
    if(!triangles) throw Error('Sin caras trianguladas')
    self.postMessage({parts,triangles,messages,root:model.root,empty:model.meshes.length-parts.length,
      bytes:transfers.reduce((sum,b)=>sum+b.byteLength,0)},transfers)
  } catch(e){ self.postMessage({error:e.message||'STEP no compatible con el lector local'}) }
}
