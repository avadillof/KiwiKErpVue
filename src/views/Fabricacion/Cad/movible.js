import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue'
/**
 * Diálogo que se arrastra por la cabecera para ver lo que hay detrás. PrimeVue lo mueve; aquí se deja salir en parte de la pantalla (ocupa casi toda), se
 * recoge para que siempre quede de dónde cogerlo y se aclara el fondo en cuanto se mueve. Al cerrarlo vuelve al centro; al pasar de pieza se queda donde está.
 */
export function useMovible(visible){
  const box=ref(),moved=ref(false)
  watch(visible,v=>{if(!v)moved.value=false})
  function settle(){
    const el=moved.value&&box.value?.container
    if(!el)return
    const r=el.getBoundingClientRect(),grip=180,header=70
    el.style.left=Math.min(Math.max(r.left,grip-r.width),innerWidth-grip)+'px'
    el.style.top=Math.min(Math.max(r.top,0),innerHeight-header)+'px'
  }
  onMounted(()=>addEventListener('resize',settle))
  onBeforeUnmount(()=>removeEventListener('resize',settle))
  return {box,settle,move:()=>{moved.value=true},pt:computed(()=>({
    header:{style:{cursor:'move'},title:'Arrastra para mover'},
    mask:moved.value?{style:{background:'rgba(20,35,20,.1)',animation:'none'}}:{}
  }))}
}
