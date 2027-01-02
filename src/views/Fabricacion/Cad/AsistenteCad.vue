<script setup lang="ts">
import { onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { cadAccess, canReadCad } from './consulta'
import Expediente from './Expediente.vue'

const auth = useAuthStore()
const granted = ref(false)
const checking = ref(false)
let controller: AbortController | undefined
const session = auth.portalSession

function clear() {
  controller?.abort()
  granted.value = false
  checking.value = false
}

async function verify() {
  if (checking.value || session !== auth.portalSession) return
  const request = new AbortController()
  controller = request
  checking.value = true
  const ok = await cadAccess(request.signal)
  if (request.signal.aborted) return
  // Sin respuesta se conserva lo abierto, con sus decisiones: el Back vuelve a comprobar el permiso en cada petición.
  if (ok !== undefined) granted.value = ok
  checking.value = false
}

watch(() => [auth.portalSession, auth.sessionExpired, auth.user?.pkid, auth.loginAccess, canReadCad()], clear, { flush: 'sync' })
let timer: ReturnType<typeof setInterval> | undefined
function enter() {
  if (timer !== undefined) return
  void verify()
  // El servidor puede revocar permisos durante la revisión de un montaje largo.
  timer = setInterval(() => { if (granted.value) void verify() }, 60000)
}
function leave() {
  clearInterval(timer)
  timer = undefined
  clear()
}
onMounted(enter)
onActivated(enter)
onDeactivated(leave)
onBeforeUnmount(leave)
</script>

<template>
  <Expediente v-if="granted" />
  <div v-else class="p-4" role="status">
    {{ checking ? 'Verificando acceso…' : 'No se puede abrir «Del diseño a fabricación». Comprueba los permisos y la sesión.' }}
    <RouterLink :to="{ name: 'Fabricacion' }">Volver a Fabricación</RouterLink>
  </div>
</template>
