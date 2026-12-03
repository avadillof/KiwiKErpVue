<template>
  <section class="application-modules">
    <header class="modules-heading">
      <div>
        <span class="modules-eyebrow">Disponibilidad general</span>
        <h2>Módulos de la empresa</h2>
        <p>
          Decide qué áreas utiliza esta empresa. Un módulo desactivado se oculta
          y no puede abrirse por su dirección, tampoco para administradores.
        </p>
      </div>
      <Tag
        :value="`${enabledCount} de ${modules.length} activos`"
        severity="success"
      />
    </header>

    <div class="modules-warning">
      <i class="pi pi-info-circle" />
      <span>
        Esta configuración actúa antes que los permisos de usuario. No elimina
        datos y puede reactivarse en cualquier momento. Arrastra las tarjetas
        para decidir el orden de los iconos en el menú.
      </span>
    </div>

    <div v-if="loading" class="modules-loading">
      <i class="pi pi-spin pi-spinner" /> Cargando módulos…
    </div>
    <div v-else class="modules-grid">
      <article
        v-for="(module, index) in modules"
        :key="module.code"
        class="module-card"
        :class="{
          'module-card--disabled': !module.enabled,
          'module-card--dragging': draggedIndex === index,
          'module-card--drop-target': dragOverIndex === index,
        }"
        draggable="true"
        @dragstart="startDrag(index, $event)"
        @dragover.prevent="dragOverIndex = index"
        @drop.prevent="dropAt(index)"
        @dragend="finishDrag"
      >
        <span class="module-drag" title="Arrastrar para ordenar">
          <i class="pi pi-bars" />
        </span>
        <span
          class="module-icon"
          :style="{ color: module.colorIcono, background: module.bgIcono }"
        >
          <i :class="module.icono" />
        </span>
        <span class="module-copy">
          <strong>{{ module.nombre }}</strong>
          <small>{{ module.descripcion }}</small>
          <em>{{
            module.enabled ? "Visible y accesible" : "Oculto para todos"
          }}</em>
        </span>
        <Checkbox
          v-model="module.enabled"
          binary
          :aria-label="`Mostrar u ocultar ${module.nombre}`"
          @click.stop
        />
      </article>
    </div>

    <footer class="modules-footer">
      <div class="kiwik-separator" />
      <Button
        label="Guardar configuración de módulos"
        icon="pi pi-save"
        :loading="saving"
        :disabled="loading"
        @click="save"
      />
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { backendUrl } from "@/services/backendUrl";
import { APP_MODULES } from "@/services/Frm_Main/modules";
import { useAuthStore } from "@/stores/authStore";
import { useSecurityStore } from "@/stores/securityStore";

type ModuleRow = {
  code: string;
  nombre: string;
  descripcion: string;
  icono: string;
  colorIcono: string;
  bgIcono: string;
  enabled: boolean;
  order: number;
};

const authStore = useAuthStore();
const securityStore = useSecurityStore();
const toast = useToast();
const loading = ref(false);
const saving = ref(false);
const modules = ref<ModuleRow[]>([]);
const draggedIndex = ref<number | null>(null);
const dragOverIndex = ref<number | null>(null);
const enabledCount = computed(
  () => modules.value.filter((module) => module.enabled).length,
);

const requestConfig = () =>
  authStore.portalSession ? authStore.portalRequestConfig() : {};

const moduleDefinitions = () => {
  const unique = new Map<string, (typeof APP_MODULES)[number]>();
  APP_MODULES.forEach((module) => {
    if (module.applicationModule && !unique.has(module.applicationModule)) {
      unique.set(module.applicationModule, module);
    }
  });
  return unique;
};

const apply = (saved: any[]) => {
  const savedRows = [...(saved || [])].sort(
    (left, right) => Number(left?.order ?? 999) - Number(right?.order ?? 999),
  );
  const states = new Map(savedRows.map((item) => [String(item.code), item]));
  const definitions = moduleDefinitions();
  const orderedCodes = [
    ...savedRows
      .map((item) => String(item.code))
      .filter((code) => definitions.has(code)),
    ...[...definitions.keys()].filter((code) => !states.has(code)),
  ];
  modules.value = orderedCodes.map((code, index) => {
    const definition = definitions.get(code)!;
    const savedState = states.get(code);
    return {
      code,
      nombre: definition.nombre,
      descripcion: definition.descripcion,
      icono: definition.icono,
      colorIcono: definition.colorIcono,
      bgIcono: definition.bgIcono,
      enabled: savedState?.enabled !== false,
      order: index + 1,
    };
  });
};

const startDrag = (index: number, event: DragEvent) => {
  draggedIndex.value = index;
  dragOverIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", modules.value[index].code);
  }
};

const dropAt = (targetIndex: number) => {
  if (draggedIndex.value === null || draggedIndex.value === targetIndex) {
    finishDrag();
    return;
  }
  const [moved] = modules.value.splice(draggedIndex.value, 1);
  modules.value.splice(targetIndex, 0, moved);
  modules.value.forEach((module, index) => {
    module.order = index + 1;
  });
  finishDrag();
};

const finishDrag = () => {
  draggedIndex.value = null;
  dragOverIndex.value = null;
};

const load = async () => {
  loading.value = true;
  try {
    // La disponibilidad se necesita antes de construir el menú y es una
    // consulta global de solo lectura. El guardado continúa autenticado.
    const response = await axios.get(backendUrl("/WebApplicationModules"));
    apply(response.data);
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudieron cargar los módulos",
      detail:
        typeof error?.response?.data === "string"
          ? error.response.data
          : "Revisa la conexión con el servidor.",
      life: 4500,
    });
  } finally {
    loading.value = false;
  }
};

const save = async () => {
  saving.value = true;
  try {
    const response = await axios.put(
      backendUrl("/WebApplicationModules"),
      {
        modules: Object.fromEntries(
          modules.value.map((module) => [module.code, module.enabled]),
        ),
        order: modules.value.map((module) => module.code),
      },
      requestConfig(),
    );
    apply(response.data);
    securityStore.setApplicationModules(response.data);
    toast.add({
      severity: "success",
      summary: "Módulos actualizados",
      detail:
        "El menú y los accesos se han actualizado para todos los usuarios.",
      life: 3500,
    });
  } catch (error: any) {
    toast.add({
      severity: "error",
      summary: "No se pudo guardar la configuración",
      detail:
        typeof error?.response?.data === "string"
          ? error.response.data
          : "Revisa los datos e inténtalo de nuevo.",
      life: 4500,
    });
  } finally {
    saving.value = false;
  }
};

onMounted(load);
</script>

<style scoped>
.application-modules {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  color: #263144;
}
.modules-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 16px;
}
.modules-eyebrow {
  color: #648506;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.modules-heading h2 {
  margin: 4px 0;
  color: #1f2937;
}
.modules-heading p {
  max-width: 760px;
  margin: 0;
  color: #6d7787;
  line-height: 1.5;
}
.modules-warning {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 18px;
  padding: 11px 14px;
  border: 1px solid #d8e6b5;
  border-radius: 10px;
  color: #4a5d19;
  background: #f5f9e9;
  font-size: 0.86rem;
}
.modules-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.module-card {
  display: flex;
  align-items: center;
  gap: 13px;
  min-height: 112px;
  padding: 15px;
  border: 1px solid #dfe5eb;
  border-radius: 13px;
  background: #fff;
  cursor: grab;
  transition:
    border-color 0.15s,
    box-shadow 0.15s,
    opacity 0.15s;
}
.module-card:active {
  cursor: grabbing;
}
.module-card--dragging {
  opacity: 0.42;
}
.module-card--drop-target {
  border-color: #9cc10a;
  box-shadow: 0 0 0 2px rgba(156, 193, 10, 0.18);
}
.module-drag {
  display: grid;
  width: 22px;
  flex: 0 0 22px;
  place-items: center;
  color: #9aa3ae;
  font-size: 0.82rem;
}
.module-card:hover {
  border-color: #bace78;
  box-shadow: 0 7px 18px rgba(37, 48, 0, 0.07);
}
.module-card--disabled {
  opacity: 0.65;
  background: #f7f8f9;
}
.module-icon {
  display: grid;
  width: 46px;
  height: 46px;
  flex: 0 0 46px;
  place-items: center;
  border-radius: 12px;
  font-size: 1.12rem;
}
.module-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}
.module-copy strong {
  color: #253047;
  font-size: 1rem;
}
.module-copy small {
  color: #7a8494;
  line-height: 1.35;
}
.module-copy em {
  margin-top: 3px;
  color: #648506;
  font-size: 0.74rem;
  font-style: normal;
  font-weight: 750;
}
.module-card--disabled .module-copy em {
  color: #9b3d3d;
}
.modules-loading {
  display: grid;
  min-height: 260px;
  place-items: center;
  color: #768092;
}
.modules-footer {
  margin-top: auto;
  padding-top: 24px;
  text-align: right;
}
.kiwik-separator {
  height: 1px;
  margin-bottom: 14px;
  background: #9cc10a;
}
@media (max-width: 820px) {
  .modules-grid {
    grid-template-columns: 1fr;
  }
  .modules-heading {
    flex-direction: column;
  }
}
</style>
