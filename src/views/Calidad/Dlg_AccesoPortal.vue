<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="Acceso al Portal de Colaboración" :style="{ width: 'min(600px, 96vw)' }" :draggable="false" :closable="!busy">
    <div class="flex flex-column gap-3 pt-2">
      <FloatLabel v-if="picking" variant="on"><AutoComplete v-model="guest" inputId="ap-who" :suggestions="guests" :optionLabel="(x) => (typeof x === 'string' ? x : x.name)" forceSelection completeOnFocus fluid :delay="300" :invalid="tried && !person" @complete="search($event.query)" @option-select="choose($event.value)"><template #option="{ option }"><span class="ap-who"><b>{{ option.name }}</b><small>{{ option.company }}, {{ option.email }}</small></span></template><template #empty>No hay contactos con correo que coincidan.</template></AutoComplete><label for="ap-who">Contacto *</label></FloatLabel>
      <div v-else class="ap-who"><b>{{ person?.name }}</b><small v-if="person?.company">{{ person.company }}</small></div>
      <Skeleton v-if="loading" height="6rem" />
      <template v-else-if="data">
        <Message v-if="!data.open" severity="warn" :closable="false" icon="pi pi-power-off">El apartado de Calidad del Portal está cerrado en esta instalación. Puedes dejar preparada la autorización, pero nadie entrará hasta abrirlo.</Message>
        <template v-if="current">
          <Message severity="success" :closable="false" icon="pi pi-check-circle"><b>Autorizado como inspector</b> por {{ current.grantedBy }} el {{ stamp(current.grantedAt) }}. Entra con {{ current.email }}.</Message>
          <FloatLabel v-if="revoking" variant="on"><Textarea id="ap-why" v-model="reason" rows="2" autoResize maxlength="500" fluid autofocus :invalid="tried && !reason.trim()" /><label for="ap-why">Por qué se retira *</label></FloatLabel>
        </template>
        <template v-else>
          <Message v-if="stale" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">La autorización anterior ya no vale: el contacto cambió de empresa o de correo, o dejó de estar activo.</Message>
          <fieldset class="ap-kinds"><legend>Cómo colabora</legend>
            <label for="ap-insp"><RadioButton v-model="profile" inputId="ap-insp" value="INSPECTOR" /><span><b>Inspector</b><small>Ve solo las inspecciones que tenga asignadas y envía sus actas.</small></span></label>
            <label for="ap-prov" class="off"><RadioButton v-model="profile" inputId="ap-prov" value="SUPPLIER" disabled /><span><b>Proveedor</b><small>Todavía no tiene su apartado en el Portal.</small></span></label>
          </fieldset>
          <p class="ap-note">No le da acceso al ERP ni a las Tareas del Portal. Autorizarle no le envía nada: el enlace se manda después.</p>
        </template>
        <Fieldset v-if="past.length" legend="Anteriores" toggleable collapsed>
          <ul class="ap-past"><li v-for="r in past" :key="r.id">{{ PORTAL_PROFILE[r.profile] }}, del {{ stamp(r.grantedAt) }} al {{ stamp(r.revokedAt!) }}<small>{{ r.reason }}. Lo retiró {{ r.revokedBy }}.</small></li></ul>
        </Fieldset>
      </template>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button :label="revoking ? 'Atrás' : 'Cerrar'" severity="secondary" text :disabled="!!busy" @click="revoking ? (revoking = false) : (visible = false)" />
      <template v-if="current"><Button label="Retirar acceso" icon="pi pi-ban" severity="danger" :outlined="!revoking" :loading="busy === 'revoke'" :disabled="busy === 'link'" @click="revoke" />
        <Button v-if="!revoking" label="Enviar enlace" icon="pi pi-envelope" :loading="busy === 'link'" :disabled="!data?.open || busy === 'revoke'" @click="link" /></template>
      <Button v-else label="Autorizar" icon="pi pi-check" :loading="busy === 'grant'" :disabled="loading || !person" @click="grant" />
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
import RadioButton from "primevue/radiobutton";
import Skeleton from "primevue/skeleton";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { plantShort as stamp } from "@/libs/plantTime";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { PORTAL_PROFILE, portalAccessApi, type PortalAccessList, type PortalProfileKind } from "@/services/Calidad/portalAccessApi";
import type { Inspector } from "@/services/Calidad/qualityControlsApi";

/** Autoriza a un contacto en el apartado de Calidad del Portal, le manda el enlace o le retira el acceso. */
type Person = { id: number; name: string; company?: string | null };
const emit = defineEmits<{ changed: [] }>();
const toast = useToast();
const visible = ref(false);
const picking = ref(false);
const person = ref<Person>();
const guest = ref<Inspector | string | null>(null);
const guests = ref<Inspector[]>([]);
const data = ref<PortalAccessList>();
const profile = ref<PortalProfileKind>("INSPECTOR");
const loading = ref(false);
const revoking = ref(false);
const reason = ref("");
const tried = ref(false);
const error = ref("");
const busy = ref<"" | "grant" | "revoke" | "link">("");
const current = computed(() => data.value?.rows.find((r) => r.state === "ACTIVE"));
const stale = computed(() => data.value?.rows.some((r) => r.state === "STALE"));
const past = computed(() => data.value?.rows.filter((r) => r.state === "REVOKED") ?? []);
/** @param who sin él, se elige aquí */
function open(who?: Person, revoke = false) {
  picking.value = !who; person.value = who; guest.value = null; data.value = undefined; profile.value = "INSPECTOR"; revoking.value = false; reason.value = ""; tried.value = false; error.value = ""; visible.value = true;
  if (who) void load(who.id, revoke);
}
defineExpose({ open });
async function search(query: string) { try { guests.value = await portalAccessApi.contacts(query); } catch (e) { guests.value = []; error.value = certificateMessage(e); } }
function choose(g: Inspector) { person.value = { id: g.id, name: g.name, company: g.company }; void load(g.id); }
async function load(id: number, revoke = false) {
  loading.value = true;
  error.value = "";
  revoking.value = false;
  try { const found = await portalAccessApi.list(id); if (person.value?.id === id) { data.value = found; revoking.value = revoke; } } catch (e) { error.value = certificateMessage(e); } finally { loading.value = false; }
}
async function run(what: "grant" | "revoke" | "link", action: () => Promise<string>) {
  busy.value = what;
  error.value = "";
  try { const summary = await action(); toast.add({ severity: "success", summary, detail: person.value?.name, life: 4000 }); return true; } catch (e) { error.value = certificateMessage(e); return false; } finally { busy.value = ""; }
}
/** Se queda abierto: lo siguiente suele ser enviarle el enlace. */
async function grant() {
  tried.value = true;
  if (!person.value) return;
  if (await run("grant", async () => { data.value = await portalAccessApi.grant(person.value!.id, profile.value); return "Contacto autorizado"; })) emit("changed");
}
async function link() { if (await run("link", async () => `Enlace enviado a ${(await portalAccessApi.link(person.value!.id)).email}`)) visible.value = false; }
async function revoke() {
  if (!revoking.value) { revoking.value = true; tried.value = false; return; }
  tried.value = true;
  if (!reason.value.trim()) return;
  if (await run("revoke", async () => { await portalAccessApi.revoke(current.value!.id, reason.value.trim()); return "Acceso retirado"; })) { visible.value = false; emit("changed"); }
}
</script>

<style scoped>
.ap-who { display: grid; gap: 0.15rem; }
.ap-who small, .ap-kinds small, .ap-past small { display: block; color: var(--p-text-muted-color); }
.ap-kinds { display: grid; gap: 0.75rem; margin: 0; padding: 0; border: 0; }
.ap-kinds legend { margin-bottom: 0.5rem; padding: 0; font-weight: 600; }
.ap-kinds label { display: flex; align-items: flex-start; gap: 0.75rem; cursor: pointer; }
.ap-kinds .off { cursor: default; opacity: 0.65; }
.ap-note { margin: 0; color: var(--p-text-muted-color); line-height: 1.5; }
.ap-past { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
</style>
