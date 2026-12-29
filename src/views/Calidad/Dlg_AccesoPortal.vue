<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="Portal de Colaboración" :style="{ width: 'min(680px, 96vw)' }" :draggable="false" :closable="!busy">
    <div class="flex flex-column gap-3 pt-2">
      <FloatLabel v-if="picking" variant="on"><AutoComplete v-model="guest" inputId="ap-who" :suggestions="guests" :optionLabel="(x) => (typeof x === 'string' ? x : x.name)" forceSelection completeOnFocus fluid :delay="300" :disabled="!!busy" @complete="search($event.query)" @option-select="choose($event.value)"><template #option="{ option }"><span class="ap-who"><b>{{ option.name }}</b><small>{{ option.company }}, {{ option.email }}</small></span></template><template #empty>No hay contactos con correo que coincidan.</template></AutoComplete><label for="ap-who">Contacto *</label></FloatLabel>
      <div v-else class="ap-who"><b>{{ person?.name }}</b><small>{{ [person?.company, data?.email].filter(Boolean).join(", ") }}</small></div>
      <template v-if="loading"><Skeleton v-for="n in 3" :key="n" height="5rem" /></template>
      <template v-else-if="data">
        <Message v-if="data.usable === false" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">El contacto o su empresa no están activos: ahora no puede entrar.</Message>
        <ul class="ap-roles">
          <li v-for="a in data.accesses ?? []" :key="a.role" :class="{ off: a.state === 'UNAVAILABLE' }">
            <span class="ap-icon"><i :class="ROLE[a.role].icon" aria-hidden="true"></i></span>
            <div class="ap-main">
              <div class="ap-top"><b>{{ ROLE[a.role].label }}</b><Tag :value="ROLE_STATE[a.state].label" :severity="ROLE_STATE[a.state].severity" /></div>
              <p>{{ explain(a) }}</p>
              <small v-if="a.opens.length">Ve: {{ a.opens.map((o) => PORTAL_SECTION[o]).join(", ") }}.</small>
              <template v-if="a.access">
                <small>Autorizado el {{ stamp(a.access.grantedAt) }} por {{ a.access.grantedBy }}, con {{ a.access.email }}.</small>
                <small v-if="a.access.revokedAt">Retirado el {{ stamp(a.access.revokedAt) }} por {{ a.access.revokedBy }}. Motivo: {{ a.access.reason }}</small>
              </template>
              <FloatLabel v-if="a.role === 'INSPECTOR' && revoking && current" variant="on" class="mt-2"><Textarea id="ap-why" v-model="reason" rows="2" autoResize maxlength="500" fluid autofocus :invalid="tried && !reason.trim()" /><label for="ap-why">Por qué se retira *</label></FloatLabel>
              <div v-if="a.role === 'INSPECTOR'" class="ap-do">
                <template v-if="current">
                  <Button v-if="revoking" label="No retirar" severity="secondary" text size="small" :disabled="!!busy" @click="revoking = false" />
                  <Button label="Retirar acceso" icon="pi pi-ban" severity="danger" size="small" :outlined="!revoking" :loading="busy === 'revoke'" :disabled="!!busy" @click="revoke" />
                </template>
                <Button v-else :label="a.access ? 'Volver a autorizar' : 'Autorizar'" icon="pi pi-check" size="small" :loading="busy === 'grant'" :disabled="!!busy || data.usable === false" @click="grant" />
              </div>
            </div>
          </li>
        </ul>
        <Fieldset v-if="past.length" legend="Historial" toggleable collapsed>
          <ul class="ap-past"><li v-for="r in past" :key="r.id">{{ PORTAL_PROFILE[r.profile] }}, del {{ stamp(r.grantedAt) }} al {{ stamp(r.revokedAt!) }}<small>Lo autorizó {{ r.grantedBy }}, con {{ r.email }}. Lo retiró {{ r.revokedBy }}. Motivo: {{ r.reason }}</small></li></ul>
        </Fieldset>
        <p class="ap-note">{{ data.canLink ? "El enlace es personal, sirve una sola vez y abre todo lo que esta persona pueda ver en ese momento." : "Ahora no puede entrar en ningún apartado, así que no hay enlace que enviar." }}</p>
      </template>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button label="Cerrar" severity="secondary" text :disabled="!!busy" @click="visible = false" />
      <Button label="Enviar enlace" icon="pi pi-envelope" :loading="busy === 'link'" :disabled="loading || !data?.canLink || !!busy || revoking" @click="link" />
    </div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import AutoComplete from "primevue/autocomplete";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Fieldset from "primevue/fieldset";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { plantShort as stamp } from "@/libs/plantTime";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { PORTAL_PROFILE, PORTAL_SECTION, portalAccessApi, ROLE_STATE, type PortalAccessList, type PortalRoleAccess } from "@/services/Calidad/portalAccessApi";
import type { Inspector } from "@/services/Calidad/qualityControlsApi";

/** Todos los accesos de una persona de fuera al Portal, uno por papel. Es el mismo diálogo desde Contactos y desde Configuración de calidad. */
type Person = { id: number; name: string; company?: string | null };
const ROLE: Record<PortalRoleAccess["role"], { label: string; icon: string }> = {
  CLIENT: { label: "Cliente", icon: "pi pi-briefcase" }, SUPPLIER: { label: "Proveedor", icon: "pi pi-truck" }, INSPECTOR: { label: "Inspector", icon: "pi pi-verified" },
};
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const visible = ref(false);
const picking = ref(false);
const person = ref<Person>();
const guest = ref<Inspector | string | null>(null);
const guests = ref<Inspector[]>([]);
const data = ref<PortalAccessList>();
const loading = ref(false);
const revoking = ref(false);
const reason = ref("");
const tried = ref(false);
const error = ref("");
const busy = ref<"" | "grant" | "revoke" | "link">("");
const current = computed(() => data.value?.rows.find((r) => r.profile === "INSPECTOR" && r.state === "ACTIVE"));
const past = computed(() => data.value?.rows.filter((r) => r.state === "REVOKED") ?? []);

function explain(a: PortalRoleAccess): string {
  if (a.role === "CLIENT") {
    if (a.state === "NONE") return "Su empresa no está dada de alta como cliente.";
    if (a.state === "CLOSED") return "Su empresa es cliente, pero las Tareas del Portal están cerradas en esta instalación.";
    return "Le corresponde porque su empresa es cliente. Se cambia en la ficha de la empresa, no aquí.";
  }
  if (a.role === "SUPPLIER") return `${a.company ? "Su empresa es proveedora. " : ""}Los proveedores todavía no tienen su apartado en el Portal.`;
  switch (a.state) {
    case "ACTIVE": return "Ve solo las inspecciones que tenga asignadas y envía sus actas.";
    case "CLOSED": return "Está autorizado, pero el apartado de Calidad está cerrado en esta instalación. Entrará cuando se abra.";
    case "SUMMONED": return "En esta instalación todavía entra cualquier inspector convocado. La autorización se exigirá al activar por separado el apartado de Calidad.";
    case "STALE": return "La autorización ya no vale: cambió de empresa o de correo, o dejó de estar activo.";
    case "REVOKED": return "Ya no puede entrar como inspector.";
    default: return `Vería solo las inspecciones que tenga asignadas. Autorizarle no le envía nada${data.value?.open ? "" : ", y no entrará hasta que se abra el apartado de Calidad"}.`;
  }
}
/** @param who sin él, se elige aquí */
function open(who?: Person, revoke = false) {
  picking.value = !who; person.value = who; guest.value = null; data.value = undefined; revoking.value = false; reason.value = ""; tried.value = false; error.value = ""; visible.value = true;
  if (who) void load(who.id, revoke);
}
defineExpose({ open });
async function search(query: string) { try { guests.value = await portalAccessApi.contacts(query); } catch (e) { guests.value = []; error.value = certificateMessage(e); } }
function choose(g: Inspector) { person.value = { id: g.id, name: g.name, company: g.company }; void load(g.id); }
async function load(id: number, revoke = false) {
  loading.value = true;
  error.value = "";
  data.value = undefined;
  revoking.value = false;
  reason.value = "";
  try { const found = await portalAccessApi.list(id); if (person.value?.id === id) { data.value = found; revoking.value = revoke && !!current.value; } } catch (e) { if (person.value?.id === id) error.value = certificateMessage(e); } finally { if (person.value?.id === id) loading.value = false; }
}
async function run(what: "grant" | "revoke" | "link", action: () => Promise<string>) {
  busy.value = what;
  error.value = "";
  try { const summary = await action(); toast.add({ severity: "success", summary, detail: person.value?.name, life: 4000 }); return true; } catch (e) { error.value = certificateMessage(e); return false; } finally { busy.value = ""; }
}
/** Se queda abierto: lo siguiente suele ser enviarle el enlace. */
async function grant() {
  if (await run("grant", async () => { data.value = await portalAccessApi.grant(person.value!.id, "INSPECTOR"); return "Autorizado como inspector"; })) emit("changed");
}
async function link() { if (await run("link", async () => `Enlace enviado a ${(await portalAccessApi.link(person.value!.id)).email}`)) visible.value = false; }
async function revoke() {
  if (!revoking.value) { revoking.value = true; tried.value = false; return; }
  tried.value = true;
  if (!reason.value.trim()) return;
  if (await run("revoke", async () => { await portalAccessApi.revoke(current.value!.id, reason.value.trim()); return "Acceso como inspector retirado"; })) { visible.value = false; emit("changed"); }
}
</script>

<style scoped>
.ap-who { display: grid; gap: 0.15rem; }
.ap-who small, .ap-main small, .ap-past small { display: block; color: var(--p-text-muted-color); line-height: 1.45; }
.ap-roles { display: grid; margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); list-style: none; }
.ap-roles li { display: flex; gap: 0.9rem; padding: 0.9rem 1rem; }
.ap-roles li + li { border-top: 1px solid var(--p-content-border-color); }
.ap-roles .off .ap-icon, .ap-roles .off .ap-top b { opacity: 0.6; }
.ap-icon { display: grid; width: 2.4rem; height: 2.4rem; flex: none; place-items: center; border-radius: var(--p-content-border-radius); color: var(--p-primary-color); background: var(--p-primary-50); }
.ap-main { display: grid; flex: 1; gap: 0.3rem; min-width: 0; overflow-wrap: anywhere; }
.ap-main p { margin: 0; line-height: 1.5; }
.ap-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
.ap-do { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; margin-top: 0.4rem; }
.ap-note { margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
.ap-past { display: grid; gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
</style>
