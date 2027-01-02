<!-- Alta y edición de un centro de trabajo. La comparten el maestro de centros y el asistente CAD, que añade lo suyo en el hueco del formulario. -->
<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    :header="
      form.pkid ? 'Editar centro de trabajo' : 'Nuevo centro de trabajo'
    "
    :style="{ width: 'min(760px, 96vw)' }"
    class="kiwik-dialog"
  >
    <div class="dialog-intro">
      <i class="pi pi-info-circle"></i>
      <p>
        Los centros son recursos reutilizables. La fase indicará cuáles son
        compatibles y cuál debe proponerse primero.
      </p>
    </div>
    <div class="center-form">
      <FloatLabel variant="on"
        ><InputText
          id="centerCode"
          v-model="form.code"
          maxlength="50"
          :disabled="Boolean(form.pkid)"
          class="w-full"
          autofocus
        /><label for="centerCode">Código *</label></FloatLabel
      >
      <FloatLabel variant="on"
        ><InputText
          id="centerName"
          v-model="form.name"
          maxlength="145"
          class="w-full"
        /><label for="centerName">Nombre *</label></FloatLabel
      >
      <FloatLabel variant="on"
        ><Select
          labelId="centerType"
          v-model="form.type"
          :options="WORK_CENTER_TYPES"
          optionLabel="label"
          optionValue="value"
          class="w-full"
          @change="typeChanged"
        /><label for="centerType">Tipo *</label></FloatLabel
      >
      <FloatLabel variant="on"
        ><InputNumber
          inputId="centerCost"
          v-model="form.hourlyCost"
          mode="currency"
          currency="EUR"
          locale="es-ES"
          :min="0"
          :maxFractionDigits="4"
          class="w-full"
        /><label for="centerCost">Coste por hora</label></FloatLabel
      >
      <label class="check-card"
        ><Checkbox v-model="form.external" binary /><span
          ><strong>Centro externo</strong
          ><small
            >El recurso pertenece a un proveedor o colaborador.</small
          ></span
        ></label
      >
      <FloatLabel variant="on" class="description-field"
        ><Textarea
          id="centerDescription"
          v-model="form.description"
          rows="5"
          maxlength="10000"
          autoResize
          class="w-full"
        /><label for="centerDescription"
          >Descripción y observaciones</label
        ></FloatLabel
      >
      <slot />
    </div>
    <template #footer
      ><div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button
            label="Cancelar"
            text
            @click="dialogVisible = false"
          /><Button
            :label="form.pkid ? 'Guardar cambios' : 'Crear centro'"
            icon="pi pi-check"
            :loading="saving"
            @click="save"
          />
        </div></div
    ></template>
  </Dialog>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";
import { WORK_CENTER_TYPES, type WorkCenter } from "@/services/Fabricacion/workCenters";

const emit = defineEmits<{ saved: [center: WorkCenter, isNew: boolean] }>();
const toast = useToast();
const auth = useAuthStore();
const saving = ref(false);
const dialogVisible = ref(false);
const form = reactive<WorkCenter>(emptyCenter());

function emptyCenter(): WorkCenter {
  return {
    pkid: null,
    code: "",
    name: "",
    description: "",
    type: "WORKSTATION",
    hourlyCost: null,
    external: false,
    active: true,
  };
}
const errorMessage = (error: any, fallback: string) =>
  typeof error?.response?.data === "string" ? error.response.data : fallback;
const openNew = () => {
  Object.assign(form, emptyCenter());
  dialogVisible.value = true;
};
const openEdit = (center: WorkCenter) => {
  Object.assign(form, emptyCenter(), center);
  dialogVisible.value = true;
};
const typeChanged = () => {
  if (form.type === "EXTERNAL") form.external = true;
};
const save = async () => {
  if (!form.code.trim() || !form.name.trim() || !form.type) {
    toast.add({
      severity: "warn",
      summary: "Datos incompletos",
      detail: "Indica el código, el nombre y el tipo.",
      life: 4000,
    });
    return;
  }
  saving.value = true;
  try {
    const isNew = !form.pkid;
    const { data } = await axios.post(
      backendUrl("/WebSaveManufacturingWorkCenter"),
      form,
      auth.portalRequestConfig(),
    );
    dialogVisible.value = false;
    emit("saved", data, isNew);
    toast.add({
      severity: "success",
      summary: "Centro guardado",
      detail: form.name,
      life: 3500,
    });
  } catch (error) {
    toast.add({
      severity: "error",
      summary: "No se pudo guardar el centro",
      detail: errorMessage(error, "Revisa los datos e inténtalo de nuevo."),
      life: 5000,
    });
  } finally {
    saving.value = false;
  }
};

defineExpose({ openNew, openEdit });
</script>

<style scoped>
.dialog-intro {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 18px;
  padding: 11px 13px;
  border: 1px solid #cbdafd;
  border-radius: 9px;
  color: #2758a5;
  background: #f0f6ff;
}
.dialog-intro p {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.45;
}
.center-form {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 16px 12px;
}
.description-field {
  grid-column: 1/-1;
}
.check-card {
  grid-column: 1/-1;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid #e3e8d7;
  border-radius: 8px;
  background: #fbfcf8;
  cursor: pointer;
}
.check-card span {
  display: flex;
  flex-direction: column;
}
.check-card strong {
  font-size: 0.78rem;
}
.check-card small {
  color: #7d8797;
  font-size: 0.68rem;
}
.dialog-footer {
  width: 100%;
}
.dialog-footer > div:last-child {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.kiwik-separator {
  height: 1px;
  margin: 4px 0 12px;
  background: #9cc10a;
}
@media (max-width: 680px) {
  .center-form {
    grid-template-columns: 1fr;
  }
  .description-field,
  .check-card {
    grid-column: auto;
  }
}
</style>
