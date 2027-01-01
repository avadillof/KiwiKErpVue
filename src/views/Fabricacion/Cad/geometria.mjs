// Medidas de una pieza a partir de su STEP: caja, volumen, superficie y cilindros. Son hechos del diseño, no interpretaciones.
const round=(v,d=2)=>Math.round(v*10**d)/10**d
/** Volumen y área de una malla cerrada. */
export function medidas(parts){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  let volume=0,area=0
  for(const {positions:p,indices:t} of parts){
    for(let i=0;i<p.length;i++){const k=i%3;if(p[i]<min[k])min[k]=p[i];if(p[i]>max[k])max[k]=p[i]}
    for(let i=0;i<t.length;i+=3){
      const [a,b,c]=[t[i]*3,t[i+1]*3,t[i+2]*3]
      const u=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],v=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]]
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
      area+=Math.hypot(...n)/2
      volume+=(p[a]*n[0]+p[a+1]*n[1]+p[a+2]*n[2])/6
    }
  }
  const size=[0,1,2].map(k=>round(max[k]-min[k])).sort((a,b)=>b-a)
  return {length:size[0],width:size[1],height:size[2],volume:round(Math.abs(volume),1),surface:round(area,1)}
}
/** Diámetros de las caras cilíndricas, solo si el archivo declara milímetros. */
export function cilindros(raw){
  if(!/LENGTH_UNIT\s*\(\s*\)[^;]*SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\./.test(raw)&&!/SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)[^;]*LENGTH_UNIT/.test(raw))return []
  const out=new Map()
  for(const [,r] of raw.matchAll(/=\s*CYLINDRICAL_SURFACE\s*\(\s*'[^']*'\s*,\s*#\d+\s*,\s*([\d.E+-]+)\s*\)/gi)){const d=round(Number(r)*2);if(d>0)out.set(d,(out.get(d)||0)+1)}
  return [...out].sort((a,b)=>b[0]-a[0]).slice(0,40).map(([diameter,faces])=>({diameter,faces}))
}
