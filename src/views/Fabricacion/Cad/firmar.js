import {firmas} from './formas.mjs'
// Aparte, para que un montaje grande no pare la pantalla.
self.onmessage=({data:{buffer,cad}})=>{
  try{self.postMessage([...firmas(new TextDecoder('latin1').decode(buffer),cad)])}catch{self.postMessage([])}
}
