export async function preview(rows){
  const res=await fetch('/simular',{method:'POST',headers:{'x-lab':__LAB_TOKEN__},body:JSON.stringify(rows)})
  if(!res.ok) throw Error('Simulación interrumpida. Revisa las cantidades y el lanzador local.')
  return res.json()
}
