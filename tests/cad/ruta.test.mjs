import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ahorro,avance,avisoRecurso,circular,costeOperacion,deIa,desde,envio,exigido,heredada,heredados,legible,medida,nueva,operacion,origenFase,pendientes,propio,quitar,revisar,situar,totales,sumaMateria,desglose,enlazar,idMateria,repetida,alDia,yaLoHace,depurar,retirar,repartir,porColocar,colocar,parecidos,porUnidad,titular,interna,nombrar,traducir,paraCuales,alternativaDe,recomendadas,esEtiqueta,porNombrar,antes,gastar,preparar,preparaEn,gastaEn,naturalezaSugerida,pideNaturaleza,tituloDe} from '../../src/views/Fabricacion/Cad/ruta.mjs'
import {cilindros,medidas} from '../../src/views/Fabricacion/Cad/geometria.mjs'
import {propuesta} from '../../src/views/Fabricacion/Cad/propuesta.mjs'
import {identificar} from '../../src/views/Fabricacion/Cad/articulos.mjs'
import {prepare} from '../../src/views/Fabricacion/Cad/modelo.mjs'
import {estado,restaurar} from '../../src/views/Fabricacion/Cad/guardado.mjs'

const shop={phases:[{id:1,description:'Torneado',centers:[3],hourlyCost:null,subcontracted:false},{id:2,description:'Montaje',centers:[],hourlyCost:20,subcontracted:false}],
  centers:[{id:3,name:'Tornos',hourlyCost:45,machines:[{id:4,name:'CNC',maxOperators:1,operators:[]}]},{id:6,name:'Banco',hourlyCost:null,machines:[]}]}
const ruta=(...operations)=>nueva('QA-PM-CUERPO','Cuerpo tubular',{operations})

test('tiempos y coste por unidad con la preparación repartida; sin dato no hay cifra',()=>{
  const o=operacion({phaseId:1,centerId:3,setup:30,unit:4.5})
  assert.deepEqual(costeOperacion(o,shop,10),{minutes:7.5,rate:45,cost:5.625})
  assert.equal(costeOperacion({...o,unit:null},shop,10).cost,null)
  assert.equal(costeOperacion(operacion({phaseId:2,centerId:6,unit:3}),shop,1).cost,1)
  const t=totales([{...o,basis:{setup:{kind:'HISTORY'},unit:{kind:'ESTIMATE'}}},operacion({phaseId:1})],shop,10)
  assert.equal(t.cost,5.625);assert.equal(t.missing,1);assert.equal(t.proven,1);assert.equal(t.times,2)
})
test('no se aprueba lo que no se sostiene',()=>{
  assert.deepEqual(revisar(ruta(operacion({phaseId:1,centerId:3,machineId:4,setup:1,unit:1})),shop).stop,[])
  assert.match(revisar(ruta(operacion({phaseId:1,centerId:6})),shop).stop[0],/Banco no es un centro/)
  assert.match(revisar(ruta(operacion({phaseId:1,centerId:3,operators:2})),shop).stop[0],/admiten 1/)
  assert.match(revisar(ruta(operacion({phaseId:1,centerId:3,machineId:4})),shop).warn[0],/nadie está autorizado/)
  assert.match(revisar(ruta(operacion({phaseId:2,materials:['a']})),shop,[{id:'a'},{id:'b'}]).stop[0],/1 componente/)
  assert.equal(revisar(ruta(),shop).stop.length,1)
})
test('las dependencias no cierran círculos y sobreviven al quitar una operación',()=>{
  const a=operacion(),b=operacion({after:[a.key]}),c=operacion({after:[b.key]}),r=ruta(a,b,c)
  assert.equal(circular(r,a.key,c.key),true)
  assert.equal(circular(r,c.key,a.key),false)
  quitar(r,b.key)
  assert.deepEqual(r.operations[1].after,[a.key])
  assert.deepEqual(envio(r,new Set()).operations.map(o=>[o.sequence,o.after]),[[10,[]],[20,[10]]])
})
test('una alternativa de la IA conserva su origen y solo gasta lo que está en la lista',()=>{
  const ops=desde([{sequence:10,phaseId:1,unit:3,basis:{unit:{kind:'ESTIMATE'}},materials:['a','x'],after:[]},{sequence:20,newPhase:{description:'Marcado láser',category:'MAN'},after:[10]}],{refs:new Set(['a'])})
  assert.deepEqual(ops[0].materials,['a']);assert.equal(ops[0].basis.unit.kind,'ESTIMATE')
  assert.equal(ops[1].newPhase.code,'MARCADO-LASER');assert.deepEqual(ops[1].after,[ops[0].key])
})
test('la ficha antigua de una operación no se pierde',()=>{
  assert.equal(heredada({phase:'',setup:'',minutes:''},'X'),null)
  const r=heredada({phase:'Torneado',center:'T1',setup:20,minutes:'3',description:'d'},'X')
  assert.equal(r.operations[0].unit,3);assert.match(r.operations[0].instructions,/Torneado/)
})
test('el ahorro cuenta lotes, volumen e inversión, y sin datos no da cifra',()=>{
  const r=ahorro({now:{setup:30,unit:5,rate:45},next:{setup:10,unit:2,rate:60},annual:12000,lot:500,investment:60000,years:5})
  assert.equal(r.lots,24);assert.equal(r.before,(24*30+60000)/60*45);assert.equal(r.after,(240+24000)/60*60)
  assert.equal(r.perYear,r.operating-12000);assert.ok(Math.abs(r.payback-60000/r.operating)<1e-9)
  assert.equal(ahorro({now:{unit:5,rate:null},next:{unit:2,rate:60},annual:1,lot:1}),null)
  assert.equal(ahorro({now:{unit:1,rate:10},next:{unit:2,rate:10},annual:100,lot:10,investment:5}).payback,null)
})
test('geometría: un cubo de 10 y los cilindros del cuerpo',()=>{
  const p=[0,0,0,10,0,0,10,10,0,0,10,0,0,0,10,10,0,10,10,10,10,0,10,10],t=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]
  assert.deepEqual(medidas([{positions:p,indices:t}]),{length:10,width:10,height:10,volume:1000,surface:600})
  const raw="#20 = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );\n#49 = CYLINDRICAL_SURFACE('',#50,5.2);\n#147 = CYLINDRICAL_SURFACE('',#148,3.55);"
  assert.deepEqual(cilindros(raw).map(c=>c.diameter),[10.4,7.1]);assert.deepEqual(cilindros(raw.replace('.MILLI.','$')),[])
})
test('la propuesta lleva la materia prima añadida y solo las rutas aprobadas',()=>{
  const cad={raiz:'r',filas:[{p:'r',c:'c',q:1,ids:['1'],total:1}],nodos:{r:{nombre:'R'},c:{nombre:'CUERPO'}}},s={...prepare(cad,'R'),ref:'R',edits:{},docs:[]},matches=new Map([['r',{bucket:'',why:''}],['c',{bucket:'',why:''}]])
  const c=s.nodes.get('c');c.mode='MAKE';c.materias=[{code:'BARRA-AL',description:'Barra',quantity:0.105,uomId:3,classId:1,tracking:'NONE'}]
  c.ruta=ruta(operacion({phaseId:1,materials:['mat:nBARRA-AL','zzz']}))
  let p=propuesta(s,matches)
  assert.equal(p.articles.find(a=>a.id==='c').route,undefined)
  assert.deepEqual(p.lines.find(l=>l.parent==='c'),{parent:'c',component:'mat:nBARRA-AL',quantity:0.105,original:null})
  c.ruta.approved=true;p=propuesta(s,matches)
  assert.deepEqual(p.articles.find(a=>a.id==='c').route.operations[0].materials,['mat:nBARRA-AL'])
  c.ruta.applied={revision:'01'};assert.equal(propuesta(s,matches).articles.find(a=>a.id==='c').route,undefined)
})
test('al cambiar de máquina, el tiempo de otra ruta deja de estar acreditado',()=>{
  const o=operacion({centerId:3,machineId:4,unit:3,basis:{unit:{kind:'HISTORY',source:'RUT-1'},setup:{kind:'MANUAL'}}})
  situar(o,{machineId:4});assert.equal(o.basis.unit.kind,'HISTORY')
  situar(o,{machineId:5});assert.equal(o.basis.unit.kind,'ESTIMATE');assert.equal(o.basis.setup.kind,'MANUAL');assert.equal(o.machineId,5)
})
test('lo pendiente de una alternativa se junta y no enseña referencias internas',()=>{
  const s={phases:[],centers:[{id:18,name:'Torneado',machines:[]},{id:22,name:'Especiales',machines:[{id:1}]}]}
  const ops=[{sequence:10,centerId:22,missing:'C22 no lista una máquina concreta'},{sequence:20,centerId:18},{sequence:30,centerId:18},{sequence:40,centerId:null}]
  const r=pendientes(ops,['Operación 10: gastaba un material que no está en la lista.','Operación 20: citaba una máquina que no existe. Se ha quitado.'],s)
  assert.deepEqual(r.resources,['Elegir la máquina de «Especiales» (operación 10).','Dar de alta la máquina de «Torneado» (operaciones 20, 30).','Elegir el centro de trabajo (operación 40).','Citaba una máquina que no existe. Se ha quitado (operación 20).'])
  assert.equal(legible('C22 y C18 sin máquina; acero C45',ops,s),'«Especiales» y «Torneado» sin máquina; acero C45')
})
test('se sabe de dónde sale cada fase y al Back solo va lo suyo',()=>{
  const [a,b]=desde([{sequence:10,phaseId:1},{sequence:20,newPhase:{description:'Sierra',category:'MEC'}}])
  assert.equal(origenFase(a,'IA'),'master');assert.equal(origenFase(b,'IA'),'ia')
  assert.equal(origenFase(operacion({newPhase:{description:'x'}}),'IA'),'ia','borrador anterior')
  assert.equal(origenFase(operacion({newPhase:{description:'x',ai:false}}),'IA'),'own')
  assert.equal(origenFase(operacion(),'IA'),null)
  const r=nueva('X','X',{source:'IA',operations:[a,b]});b.instructions='Recoger B1 y B2'
  assert.deepEqual(Object.keys(envio(r,new Set()).operations[1].newPhase),['code','description','category'])
  assert.ok(revisar(r,null).warn.some(x=>x.includes('«B1»')))
  b.instructions='Roscar VALV-B1-02';assert.ok(!revisar(r,null).warn.some(x=>x.includes('«B1»')))
  assert.equal(medida('unidad por portaminas'),'unidad');assert.equal(medida('m'),'m');assert.equal(medida('kg/ud'),'kg')
})
test('lo que ya dice la ficha de un artículo reutilizado no se pide otra vez',()=>{
  const item={code:'MINA',tracking:'No aplica',process:''},a={id:'a',mode:'BUY',action:'Reutilizar',tracking:'',quality:'',control:''}
  const de=(m,x)=>{const r=avance({...a,...x},{cad:{filas:[]}},null,new Map([['a',m]]));return {...r,missing:r.missing.map(y=>y.text)}}
  assert.deepEqual(de({item}),{missing:[],started:true,draft:true,complete:true})
  assert.equal(de({item,bucket:'Código exacto'},{action:'Pendiente'}).complete,true)
  assert.deepEqual(de({item,bucket:'Candidato'},{action:'Pendiente'}),{missing:['trazabilidad','qué se exige a la pieza'],started:false,draft:false,complete:false},'un parecido no cuenta')
  assert.equal(de({item,bucket:'Código exacto'},{action:'Proponer alta'}).missing.length,2)
  assert.deepEqual(de({},{tracking:'Por lote',quality:'3.1'}).missing,['qué se exige a la pieza'],'un texto libre no exige nada')
  assert.equal(de({},{tracking:'No aplica',quality:'No aplica',control:'No aplica'}).complete,true)
  assert.equal(de({item:{...item,tracking:''}}).missing.length,2,'sin dato no se da por hecho')
  assert.deepEqual(de({},{mode:'MAKE',ruta:null,tracking:'Por lote',quality:'No aplica',control:'No aplica'}).missing,['materia prima','definir la ruta'])
  assert.deepEqual(de({item:{...item,process:'RUT-1',bom:[]}},{mode:'MAKE',ruta:null}).missing,['materia prima'],'tiene ruta, pero no lista')
  assert.equal(de({item:{...item,process:'RUT-1',bom:[{status:'DRAFT'}]}},{mode:'MAKE',ruta:null}).complete,true)
})
test('lo que se exige sale de Calidad: certificados elegidos, los de su clase o controles de la ruta',()=>{
  const r=(id,typeId,className,more)=>({id,typeId,className,typeName:'T'+typeId,typeActive:true,excluded:false,onPurchase:true,onManufacture:false,...more})
  const shop={certificates:{classes:[{id:1,name:'Pieza / Muelle'},{id:2,name:'Piezas raras'}],requirements:[r(1,7,'Pieza'),r(2,8,'Pieza'),r(3,8,'Pieza / Muelle',{excluded:true}),r(4,9,'Pieza',{onPurchase:false,onManufacture:true})]}}
  const a={mode:'BUY',alta:{classId:1},quality:'',certificados:[]}
  assert.deepEqual(heredados(a,shop).map(x=>x.typeId),[7],'la clase más cercana manda')
  assert.deepEqual(heredados({...a,mode:'MAKE'},shop).map(x=>x.typeId),[9])
  assert.deepEqual(heredados({...a,alta:{classId:2}},shop),[],'«Piezas raras» no cuelga de «Pieza»')
  assert.equal(exigido(a,null),false)
  assert.equal(exigido({...a,certificados:[{typeId:7}]},null),true)
  assert.equal(exigido({...a,mode:'MAKE',ruta:{operations:[operacion({controls:[{controlId:1}]})]}},null),true)
})
test('un código idéntico contrastado no necesita justificación; otro código, sí',()=>{
  const cat={rows:[{id:1,code:'MINA',description:'Mina',attrs:[],active:true,classification:'',unit:'ud'},{id:2,code:'OTRA',description:'Otra',attrs:[],active:true,classification:'',unit:'ud'}],complete:true}
  const n={name:'MINA',action:'Reutilizar',link:1,ack:true,reason:''}
  assert.equal(identificar(n,cat).state,0)
  assert.notEqual(identificar({...n,ack:false},cat).state,0)
  assert.notEqual(identificar({...n,link:2},cat).state,0)
  assert.equal(identificar({...n,link:2,reason:'Equivalente'},cat).state,0)
})
test('se sabe qué ha elegido la IA y su aviso se dice para quien lo resuelve',()=>{
  const s={phases:[],centers:[{id:22,name:'Especiales',machines:[]},{id:18,name:'Torneado',machines:[{id:1,name:'T',operators:[],maxOperators:1}]}]}
  const [o]=desde([{sequence:10,phaseId:1,centerId:22,missing:'C22 no lista una máquina concreta para sierra'}])
  assert.equal(deIa(o,'IA','center'),true);assert.equal(deIa(o,'IA','machine'),false);assert.equal(deIa(o,'MANUAL','center'),false)
  assert.match(avisoRecurso(o,s),/«Especiales» no tiene ninguna máquina/)
  propio(o,'IA','center','machine');o.centerId=18
  assert.equal(deIa(o,'IA','center'),false);assert.equal(deIa(o,'IA','phase'),true)
  assert.match(avisoRecurso(o,s),/Elige una de «Torneado»/)
  o.machineId=1;assert.equal(avisoRecurso(o,s),'')
  o.missing='C18 necesita mordaza blanda';assert.equal(avisoRecurso(o,s),'La IA ha echado algo en falta: «Torneado» necesita mordaza blanda')
  assert.equal(deIa(desde([{sequence:10,phaseId:1}],{basis:{kind:'HISTORY'}})[0],'IA','phase'),true,'borrador sin apuntar: por sus tiempos')
})

test('fabricar sin decir de qué queda pendiente aunque la ruta ya esté aprobada',()=>{
  const shop={phases:[{id:1,centers:[],description:'Tornear'}],centers:[{id:3,name:'Tornos',machines:[{id:4,maxOperators:1,operators:[1]}]}],certificates:{}}
  const a={id:'b',mode:'MAKE',naturaleza:'MATERIAL',action:'Proponer alta',tracking:'No aplica',quality:'No aplica',materias:[],sinMaterial:null,ruta:nueva('B','B',{approved:true,operations:[operacion({phaseId:1,centerId:3,setup:1,unit:1})]})}
  const s={cad:{filas:[]},nodes:new Map(),edits:{}},see=()=>{const r=avance(a,s,shop,new Map());return [r.missing.map(x=>x.text),r.draft,r.complete]}
  assert.deepEqual(see(),[['materia prima'],false,false])
  assert.match(revisar(a.ruta,shop,[],true).stop[0],/materia prima/)
  a.sinMaterial='Lo entrega el cliente';assert.deepEqual(see(),[[],true,true])
  a.sinMaterial=null;a.materias=[{code:'TUBO',quantity:1}]
  assert.deepEqual(see(),[[],true,true])
  // Sin centro hay borrador, pero no se puede fabricar. Un centro propio sin máquinas tampoco sirve.
  a.ruta.operations[0].centerId=null;assert.deepEqual(see(),[['centro de trabajo'],true,false])
  a.ruta.operations[0].centerId=3;shop.centers[0].machines=[];assert.deepEqual(see(),[['centro de trabajo'],true,false])
  // Un fallo que aparece después de aprobar se dice: no queda escondido tras el visto bueno.
  a.ruta.operations.push(operacion({phaseId:null,centerId:3}));assert.deepEqual(see()[0],['corregir la ruta','centro de trabajo'])
})

test('la cantidad de materia prima se suma aparte y lo que no se sabe se dice',()=>{
  assert.equal(sumaMateria({net:0.1,allowance:0.003,waste:0.002}),0.105)
  assert.equal(sumaMateria({net:null,allowance:1}),null,'sin la neta no hay total')
  assert.equal(desglose({net:0.1,allowance:0.003,waste:null}),'Neta 0,1, sobrematerial 0,003, merma sin dato')
  assert.equal(desglose({quantity:2}),'','las de antes no traían el reparto')
})

test('un producto nuevo se propone en el expediente, se comparte entre piezas y nace una sola vez',()=>{
  const cad={raiz:'r',filas:[{p:'r',c:'c',q:1,ids:['1'],total:1},{p:'r',c:'d',q:1,ids:['2'],total:1}],nodos:{r:{nombre:'R'},c:{nombre:'CUERPO'},d:{nombre:'CASQUILLO'}}},s={...prepare(cad,'R'),ref:'R',edits:{},docs:[]}
  const matches=new Map(['r','c','d'].map(id=>[id,{bucket:'',why:''}])),form={code:'TUBO',description:'Tubo',purchasePrice:3}
  s.altas=[{id:'t1',code:'TUBO',description:'Tubo',unit:'m',form}]
  const c=s.nodes.get('c'),d=s.nodes.get('d')
  for(const n of [c,d])Object.assign(n,{mode:'MAKE',materias:[{alta:'t1',productId:null,code:'viejo',description:'viejo',quantity:1}]})
  c.ruta=nueva('C','C',{operations:[operacion({phaseId:1,materials:['mat:at1']})],approved:true})
  const p=propuesta(s,matches),tube=p.articles.filter(a=>a.id.startsWith('mat:'))
  assert.equal(tube.length,1,'dos piezas, un alta')
  assert.deepEqual(tube[0].article,{code:'TUBO',description:'Tubo',sheet:form})
  assert.deepEqual(p.lines.filter(l=>l.component==='mat:at1').map(l=>l.parent),['c','d'],'no va en el conjunto')
  assert.equal(alDia(s,c.materias[0]).unit,'m','manda la propuesta, no la copia')
  assert.match(repetida(s,{code:' tubo ',description:'x'}).text,/Ya está propuesto/)
  assert.equal(repetida(s,{code:'TUBO',description:'x'},'t1'),null)
  // Guardar y recuperar. Con la ficha abierta se guarda lo de antes de abrirla.
  assert.equal(restaurar(JSON.parse(JSON.stringify(estado(s))),cad).altas[0].form.purchasePrice,3)
  assert.deepEqual(estado(s,{id:'c',node:JSON.stringify(c),edits:{},altas:'[]'}).altas,[])
  // Al crearse, todas las piezas y sus operaciones pasan a usar el artículo.
  enlazar(s,'mat:at1',{id:9,code:'TUBO-1',description:'Tubo'})
  assert.deepEqual([c,d].map(n=>idMateria(n.materias[0])),['mat:p9','mat:p9'])
  assert.deepEqual([c.materias[0].code,c.ruta.operations[0].materials[0],s.altas.length],['TUBO-1','mat:p9',0])
})

test('lo que KiwiKERP ya hace al terminar la orden no es una operación',()=>{
  const fase=(description,more)=>({newPhase:{description},instructions:'',...more}),serie={tracking:'Por número de serie'}
  assert.match(yaLoHace(fase('Etiquetado de número de serie'),null,serie),/ofrece imprimir/)
  assert.match(yaLoHace(fase('Etiquetado de número de serie'),null,{...serie,etiquetas:'ALWAYS'}),/abre la impresión/)
  assert.match(yaLoHace(fase('Etiquetado',{instructions:'Pega la etiqueta con su número de serie'}),null,serie),/KiwiKERP/)
  for(const x of ['Etiquetado','Etiquetado de caja','Limpieza y etiquetado de número de serie','Grabado láser del número de serie','Marcado de número de serie','Montaje en serie','Torneado',''])assert.equal(yaLoHace(fase(x),null,serie),null,x)
  assert.equal(yaLoHace(fase('Etiquetado de número de serie'),null,{tracking:'Por lote'}),null)
  assert.equal(yaLoHace(fase('Etiquetado de número de serie'),null,{...serie,etiquetas:'NO'}),null,'si no se imprimen, no está cubierto')
  assert.equal(yaLoHace(fase('Etiquetado de número de serie'),null,serie,{tracking:'Por número de serie',labels:'NO'}),null,'manda la ficha')
})
test('una propuesta ya guardada se enseña y se copia sin la operación que sobra',()=>{
  const op=(sequence,description,more)=>({sequence,newPhase:{description},after:sequence>10?[sequence-10]:[],materials:[],raw:[],controls:[],...more})
  const a={name:'CNC',warnings:['Operación 20: aviso suyo.','Operación 30: sin centro.'],operations:[op(10,'Torneado'),op(20,'Etiquetado de número de serie',{raw:['MP1'],controls:[{name:'Etiqueta legible'},{name:'Longitud'}]}),op(30,'Embalaje')]}
  const clean=depurar(a,null,{tracking:'Por número de serie'})
  assert.deepEqual(clean.operations.map(o=>[o.sequence,o.newPhase.description,o.after]),[[10,'Torneado',[]],[20,'Embalaje',[10]]])
  assert.deepEqual(clean.operations.map(o=>[o.raw,o.controls]),[[[],[]],[[],[]]],'estar al lado no es un motivo')
  assert.deepEqual(clean.pending.map(p=>p.name),['MP1','Etiqueta legible','Longitud'])
  assert.deepEqual(clean.warnings,['Operación 20: sin centro.'])
  assert.equal(a.operations.length,3,'la propuesta guardada no cambia')
  assert.equal(depurar(a,null,{tracking:'Por lote'}),a)
  const fisica={...a,operations:[a.operations[0],{...a.operations[1],physical:true}]}
  assert.equal(depurar(fisica,null,{tracking:'Por número de serie'}),fisica)
  assert.equal(desde(fisica.operations)[1].fisica,true)
})
test('lo que llevaba la operación quitada solo cambia de sitio con un motivo',()=>{
  const ops=()=>[operacion({key:'a',newPhase:{description:'Torneado'},instructions:'Tornea el tubo de aluminio. Comprueba la longitud total.'}),operacion({key:'b',newPhase:{description:'Montaje'},instructions:'Coloca el QA-MUELLE y el clip.'}),operacion({key:'c',newPhase:{description:'Embalaje'},instructions:'Revisa que el clip no se mueve.'})]
  const parts=[{id:'1',code:'QA-MUELLE',description:'Resorte'},{id:'2',code:'X-9',description:'Clip'},{id:'3',code:'QA-MUELLE-2',description:'Resorte corto'},{id:'4',code:'QA-GOMA',description:'Goma'}],raws=[{key:'MP1',description:'Tubo de aluminio'},{key:'MP2',description:'Grasa'}]
  const o=ops(),gone={materials:['1','2','3'],raw:['MP1','MP2'],controls:[{name:'Longitud total',criterion:'100'},{name:'Estanqueidad'},{name:'Etiqueta legible'}]}
  const r=repartir(gone,'Etiquetado',o,{parts,raws})
  assert.deepEqual(o.map(x=>[x.materials,x.raw,x.controls.map(c=>c.name)]),[[[],['MP1'],['Longitud total']],[['1'],[],[]],[[],[],[]]])
  assert.deepEqual(r.pending.map(p=>p.name),['X-9','QA-MUELLE-2','Grasa','Estanqueidad','Etiqueta legible'],'dos lo nombran, o ninguna: decide Ingeniería')
  const all=[...r.pending,...r.moved].length
  assert.equal(all,8,'nada se pierde')
  // Si otra ya lo lleva, no se duplica. Con otro criterio, es otro control.
  const own=ops();own[2].materials=['4'];own[2].controls=[{name:'Peso',criterion:'10 g'}]
  assert.deepEqual(repartir({materials:['4'],controls:[{name:'Peso',criterion:'10 g'},{name:'Peso',criterion:'12 g'}]},'E',own,{parts}).pending.map(p=>p.control.criterion),['12 g'])
  // Con una sola operación, el material no puede ir a otra; un control puede que sobre.
  const one=[ops()[0]]
  assert.deepEqual([repartir({materials:['4'],controls:[{name:'Estanqueidad'}]},'E',one,{parts}).pending.map(p=>p.name),one[0].materials],[['Estanqueidad'],['4']])
})
test('lo pendiente impide aprobar hasta que Ingeniería lo coloca',()=>{
  const r=nueva('CUERPO','Cuerpo',{operations:[operacion({key:'a',newPhase:{code:'T',description:'Torneado',category:'MEC'}}),operacion({key:'b',newPhase:{code:'E',description:'Etiquetado de número de serie',category:'MEC'},after:['a'],materials:['x'],raw:['MP1'],controls:[{name:'Longitud'}]}),operacion({key:'c',newPhase:{code:'M',description:'Embalaje',category:'MEC'},after:['b']})]}),parts=[{id:'x',code:'QA-TAPA',description:'Tapa'}]
  retirar(r,'b',{parts})
  assert.deepEqual(r.operations.map(o=>[o.key,o.after,o.materials,o.controls]),[['a',[],[],[]],['c',['a'],[],[]]])
  assert.equal(revisar(r,null,parts).stop.filter(x=>/di en qué operación va/.test(x)).length,3)
  for(const p of porColocar(r,parts))colocar(r,p,'c')
  assert.deepEqual([r.operations[1].materials,r.operations[1].raw,r.operations[1].controls.map(c=>c.name),r.operations[1].quality],[['x'],['MP1'],['Longitud'],true])
  assert.deepEqual([porColocar(r,parts),revisar(r,null,parts).stop],[[],[]])
})

test('de la materia prima que propone la IA se separa el nombre de las notas y solo se enseña lo que se parece',()=>{
  const text='Tubo de aluminio para la alternativa de corte y torno. Aleación, estado y dimensiones de suministro por confirmar; cantidad orientativa: 1 blank'
  assert.equal(titular(text).title,'Tubo de aluminio para la alternativa de corte y torno')
  assert.match(titular(text).rest,/^Aleación.*1 blank$/)
  assert.deepEqual(titular('Tubo Ø12 x 2.5'),{title:'Tubo Ø12 x 2.5',rest:''})
  const list=[['REMACHE-ALU-4','Remache de aluminio 4 mm'],['DEMO-TUBO-001','Tubo de aluminio para cuadro'],['600-507-ASSY','Conjunto casquillo separador AG1'],['081-R441','Eje sinfin para reductor 081'],['T-2','Tubos de acero']].map(([code,description])=>({code,description}))
  assert.deepEqual(parecidos(list,text).map(c=>c.code),['DEMO-TUBO-001'])
  assert.deepEqual([porUnidad('1','blank/unidad'),porUnidad('1','unidad'),porUnidad('0,1','m')],['1 blank por unidad','1 por unidad','0,1 m por unidad'])
})

test('«B1» se cambia por el código del componente en lo que lee el taller',()=>{
  const refs={B1:'QA-PM-CUERPO',B2:'QA-PM-PUNTA',B3:'QA-LAPIZ-MINA'}
  assert.equal(nombrar('Recoge B1 a B3. Anota la serie de B1; no VALV-B1-02 ni B9.',refs),'Recoge QA-PM-CUERPO, QA-PM-PUNTA y QA-LAPIZ-MINA. Anota la serie de QA-PM-CUERPO; no VALV-B1-02 ni B9.')
  const o=operacion({instructions:'Monta B2 en B1.',basis:{unit:{kind:'ESTIMATE',reason:'Mantener la trazabilidad del cuerpo B1.'}}})
  assert.equal(interna(o),'B2')
  assert.equal(traducir(o,refs),true)
  assert.deepEqual([interna(o),o.instructions,o.basis.unit.reason],['','Monta QA-PM-PUNTA en QA-PM-CUERPO.','Mantener la trazabilidad del cuerpo QA-PM-CUERPO.'])
  assert.equal(traducir(o,refs),false)
  assert.equal(interna({instructions:'Usa la VALV-B1-02'}),'')
})

// La propuesta de QA-PM-CUERPO tal como quedó guardada: sin decir qué materia prima es de cada alternativa.
const CUERPO={id:7,materials:[{description:'Tubo de aluminio para la alternativa de corte y torno. Aleación por confirmar'},{description:'Barra maciza de aluminio para la alternativa de torneado y mandrinado. Aleación por confirmar.'},{description:'Consumible o medio para identificación del número de serie, método y cantidad por unidad por confirmar.'}],
  alternatives:[['Tubo hueco de aluminio, corte y torneado','Corte del tubo'],['Barra maciza de aluminio, torneado y mandrinado','Mandrinado de la barra']].map(([name,reason])=>({name,operations:[{sequence:10,raw:[],basis:{unit:{reason}}}]}))}
const SERIE={serial:true,labels:'ASK'},names=x=>x.map(m=>m.description.split(' ')[0])
test('con el tubo elegido, la barra y la etiqueta no están pendientes y se pueden recuperar',()=>{
  const ruta={source:'IA',suggestionId:7,operations:desde(CUERPO.alternatives[0].operations)},n={materias:[],descartadas:[]}
  const r=recomendadas(CUERPO,ruta,n,SERIE)
  assert.deepEqual([names(r.show),names(r.aside)],[['Tubo'],['Barra','Consumible']])
  assert.match(r.aside[0].why,/Barra maciza/)
  assert.match(r.aside[1].why,/ya imprime/)
  assert.deepEqual(names(recomendadas(CUERPO,{...ruta,alternativa:1},n,SERIE).show),['Barra'])
  // Descartar y recuperar, también lo que se apartó solo.
  const off=recomendadas(CUERPO,ruta,{...n,descartadas:[CUERPO.materials[0].description],recuperadas:[CUERPO.materials[1].description]},SERIE)
  assert.deepEqual([names(off.show),names(off.aside)],[['Barra'],['Tubo','Consumible']])
  // Sin ruta elegida se enseñan las dos y se dice para cuál es cada una. Sin etiquetas automáticas, el consumible sigue.
  const none=recomendadas(CUERPO,null,n,{serial:true,labels:'NO'})
  assert.deepEqual([names(none.show),none.show[1].para],[['Tubo','Barra','Consumible'],['Barra maciza de aluminio, torneado y mandrinado']])
  assert.deepEqual(names(recomendadas(CUERPO,ruta,{...n,materias:[{from:CUERPO.materials[0].description}]},SERIE).show),[],'lo aceptado ya no se ofrece')
})
test('si la alternativa cita su materia prima, manda la cita; si no se sabe, no se aparta',()=>{
  const alternatives=[{name:'A',operations:[{raw:['MP1']}]},{name:'B',operations:[{raw:['MP2']}],pending:[{raw:['MP1']}]}]
  assert.deepEqual(paraCuales([{key:'MP1',description:'X'},{key:'MP2',description:'Y'},{key:'MP3',description:'Aceite de corte'}],alternatives),[[0,1],[1],null])
  assert.equal(alternativaDe({operations:[]},alternatives),-1)
  assert.deepEqual([esEtiqueta('Etiqueta de número de serie'),esEtiqueta('Placa grabada con número de serie'),esEtiqueta('Etiqueta del cliente')],[true,false,false])
})
test('las equivalencias son del mismo formato y material',()=>{
  const list=[['A','Barra de aluminio 6082'],['B','Tocho de aluminio'],['C','Tornillo de aluminio'],['D','Barra de acero'],['E','Abrazadera para barra'],['F','Aluminio en barra Ø20'],['G','Tubo de aluminio']].map(([code,description])=>({code,description}))
  assert.deepEqual(parecidos(list,'Barra maciza de aluminio Ø12').map(c=>c.code).sort(),['A','B','F'])
  assert.deepEqual(parecidos(list,'Tornillo M4').map(c=>c.code),['C'])
})
test('lo que faltaba deja de estar pendiente cuando alguien lo elige',()=>{
  const shop={phases:[],centers:[{id:1,name:'Verificación',machines:[{id:9,name:'Mesa'}]}]}
  const o=operacion({missing:'No hay un puesto de verificación',ia:{center:false}})
  assert.match(avisoRecurso(o,shop),/echado algo en falta/)
  assert.equal(avisoRecurso({...o,centerId:1},shop),'')
  assert.match(avisoRecurso({...o,centerId:1,ia:{center:true}},shop),/en falta/,'si lo puso la IA, sigue el aviso')
  assert.match(avisoRecurso({...o,missing:'Falta el utillaje de amarre',centerId:1},shop),/utillaje/,'el centro no resuelve el utillaje')
})
test('la primera vez que se nombra un componente va también su descripción',()=>{
  assert.equal(nombrar('Monta B2 en B1. Revisa B1.',{B1:'QA-CUERPO',B2:'QA-CUERPO-2'},{B1:'Cuerpo tubular'}),'Monta QA-CUERPO-2 en QA-CUERPO (Cuerpo tubular). Revisa QA-CUERPO.')
})

test('solo se renombran los borradores de la IA que nadie ha aprobado',()=>{
  const a=(id,more,instructions='Monta B1.')=>({id,ruta:{source:'IA',suggestionId:7,approved:false,applied:null,operations:[operacion({instructions})],...more}})
  assert.deepEqual(porNombrar([a('si'),a('aprobada',{approved:true}),a('creada',{applied:{}}),a('a mano',{source:'MANUAL'}),a('limpia',{},'Monta el cuerpo.'),{id:'sin ruta',ruta:null}]).map(x=>x.id),['si'])
})

// El portaminas real: recopilar en la 10, montar en la 20 y probar la escritura en la 30 con la misma fase que el montaje.
const PORTA=()=>nueva('QA-PORTAMINAS','Portaminas',{source:'IA',operations:[operacion({key:'a',newPhase:{code:'105',description:'Recopilar piezas según hoja de trazabilidad',category:'MAN'}}),operacion({key:'b',after:['a'],phaseId:9}),operacion({key:'c',after:['b'],phaseId:9,wait:null})]})
const TALLER={phases:[{id:9,description:'Montaje y acabado del lápiz',centers:[]}],centers:[],categories:[]},PIEZAS=[{id:'1',code:'QA-PM-CUERPO'},{id:'2',code:'QA-PM-PUNTA'}]
test('preparar y gastar son dos asignaciones, editables y que llegan al ERP',()=>{
  const r=PORTA()
  for(const p of PIEZAS){gastar(r,p.id,'b');preparar(r,p.id,'a')}
  assert.deepEqual(PIEZAS.map(p=>[preparaEn(r,p.id),gastaEn(r,p.id)]),[['a','b'],['a','b']])
  const sent=envio(r,new Set(['1','2'])).operations
  assert.deepEqual(sent.map(o=>[o.delivered,o.materials]),[[['1','2'],[]],[[],['1','2']],[[],[]]])
  // Si se gasta donde se preparaba, o antes, la preparación deja de tener sentido.
  gastar(r,'1','a');assert.equal(preparaEn(r,'1'),'a');assert.deepEqual(r.operations[0].delivered,['2'])
  gastar(r,'1','c');assert.equal(preparaEn(r,'1'),'c','sin decirlo, donde se gasta')
  // Cambiar el orden después no lo deja mal en silencio.
  r.operations[1].after=[];assert.match(revisar(r,TALLER,PIEZAS).stop.join(),/prepara «QA-PM-PUNTA», que se gasta en la 20/)
  assert.deepEqual([antes(PORTA(),'a','c'),antes(PORTA(),'c','a')],[true,false])
})
test('recopilar no gasta, la misma fase dos veces pide decir qué se hace y una espera sin definir no es cero',()=>{
  const r=PORTA()
  gastar(r,'1','a');gastar(r,'2','a')
  const warn=revisar(r,TALLER,PIEZAS).warn.join('\n')
  assert.match(warn,/Operación 10: solo reúne las piezas/)
  assert.match(warn,/Operación 20: usa la misma fase que la 30/)
  assert.match(warn,/Operación 30: no dice si hay que esperar/)
  r.operations[1].titulo='Montaje de mina y punta';r.operations[2].titulo='Prueba funcional de escritura'
  assert.doesNotMatch(revisar(r,TALLER,PIEZAS).warn.join(),/misma fase/)
  const sent=envio(r,new Set()).operations
  assert.deepEqual(sent.map(o=>[o.title,o.wait]),[[null,0],['Montaje de mina y punta',0],['Prueba funcional de escritura',null]])
  assert.equal(tituloDe(r.operations[0],TALLER),'Recopilar piezas según hoja de trazabilidad')
})
test('la naturaleza se sugiere, pero la elige Ingeniería',()=>{
  const n=(id,more)=>({id,action:'Proponer alta',mode:'MAKE',...more}),nodes=new Map([n('raiz'),n('cuerpo'),n('punta',{mode:'BUY'})].map(x=>[x.id,x])),s={root:'raiz',nodes,cad:{filas:[{p:'raiz',c:'cuerpo'},{p:'raiz',c:'punta'}]}}
  assert.deepEqual(['raiz','cuerpo'].map(id=>naturalezaSugerida(s,nodes.get(id))),['ASSEMBLY','MATERIAL'])
  assert.deepEqual([...nodes.values()].map(pideNaturaleza),[true,true,false],'un comprado es siempre producto físico')
  assert.equal(nodes.get('cuerpo').naturaleza,undefined)
})
