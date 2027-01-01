import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import KiwiKTheme from '../../src/theme/KiwiKTheme.ts'
import 'primeicons/primeicons.css'
import './estilo.css'
import Asistente from './Asistente.vue'

createApp(Asistente).use(PrimeVue, {
  theme: { preset: KiwiKTheme, options: { darkModeSelector: false } }
}).mount('#app')
