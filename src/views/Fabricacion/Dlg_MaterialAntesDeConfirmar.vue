<template>
  <Dialog v-model:visible="visible" modal :header="`Material para ${preview?.orderCode ?? 'la orden'}`" :style="{ width: 'min(1120px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <template v-if="preview">
      <Message v-if="changed" severity="warn" :closable="false" icon="pi pi-refresh" class="mb-3">La disponibilidad ha cambiado mientras decidías. La orden sigue en borrador: esto es lo que hay ahora.</Message>
      <div class="mac-head">
        <strong>{{ headline(preview) }}</strong>
        <p>Si la confirmas, <template v-if="preview.releaseRequired">no se podrá iniciar hasta que el material esté reservado y se libere al taller.</template><template v-else>no se podrá iniciar hasta que haya material utilizable suficiente en Almacén.</template> Confirmar no compra ni reserva nada.</p>
      </div>

      <div class="mac-table">
        <GenericDataTable :localRows="lines" :filterable="false" :showPaginator="lines.length > 25" :pageSize="25" :pageSizeOptions="[25, 50, 100]">
          <Column field="code" header="Componente" style="min-width: 190px">
            <template #body="{ data }"><strong>{{ data.code }}</strong><small v-if="data.description" class="mac-note">{{ data.description }}</small></template>
          </Column>
          <Column field="needed" header="Necesario" style="width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ q(data.needed) }}</template></Column>
          <Column field="free" header="Disponible" style="min-width: 190px">
            <template #body="{ data }">{{ q(data.free) }}<small v-for="note in stockNotes(data, q)" :key="note" class="mac-note">{{ note }}</small></template>
          </Column>
          <Column header="En camino" style="min-width: 220px">
            <template #body="{ data }">
              <span v-if="data.childQuantity > 0" class="mac-line"><b>{{ q(data.childQuantity) }}</b> en una OF hija, que se crea al confirmar</span>
              <span v-for="(item, index) in data.incoming" :key="index" class="mac-line"><b>{{ q(item.quantity) }}</b> {{ item.label }}<small class="mac-note">{{ item.reason ?? (item.date ? `Llega el ${day(item.date)}` : "") }}</small></span>
              <small v-if="data.draftPurchases > 0" class="mac-note">{{ q(data.draftPurchases) }} en pedidos en borrador, que aún no cuentan</small>
              <span v-if="!data.childQuantity && !data.incoming.length && !data.draftPurchases" class="mac-muted">—</span>
            </template>
          </Column>
          <Column field="shortfall" header="Falta para liberar" style="width: 130px" bodyClass="text-right" headerClass="text-right">
            <template #body="{ data }"><strong v-if="data.shortfall > 0" class="mac-short">{{ q(data.shortfall) }}</strong><i v-else class="pi pi-check mac-ok" role="img" aria-label="Completo"></i></template>
          </Column>
          <Column field="uncovered" header="Queda por pedir" style="width: 150px">
            <template #body="{ data }">
              <Tag v-if="data.uncovered > 0" :value="`${HOW_LABELS[(data.uncoveredHow ?? 'NONE') as keyof typeof HOW_LABELS]} ${q(data.uncovered)}`" :severity="data.uncoveredHow === 'NONE' ? 'danger' : 'warn'" />
              <span v-else class="mac-muted">—</span>
            </template>
          </Column>
        </GenericDataTable>
      </div>
      <p v-if="unknown.length" class="mac-foot">{{ unknown.join(", ") }}: su ficha no dice que se compre ni tiene ruta para fabricarlo. Revísala antes de pedirlo.</p>
      <p v-if="preview.toMake" class="mac-foot">Lo que pone «Fabricar» está en Almacén para órdenes que van antes: hará falta otra orden de fabricación.</p>
      <p v-if="!preview.canReviewPurchases" class="mac-foot">No tienes acceso a los pedidos a proveedor: lo que falte tendrá que pedirlo Compras.</p>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="mac-actions">
          <Button label="Volver al borrador" text severity="secondary" @click="answer('back')" />
          <Button label="Confirmar de todos modos" icon="pi pi-check" :severity="preview?.canReviewPurchases ? 'secondary' : undefined" :outlined="preview?.canReviewPurchases" @click="answer('confirm')" />
          <Button v-if="preview?.canReviewPurchases" label="Confirmar y revisar aprovisionamiento" icon="pi pi-shopping-cart" @click="answer('review')" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { formatQuantity } from "@/services/Fabricacion/ordersApi";
import { HOW_LABELS, headline, sortedLines, stockNotes, type MaterialChoice, type MaterialPreview } from "@/services/Fabricacion/confirmMaterial";

const props = defineProps<{ modelValue: boolean; preview: MaterialPreview | null; changed: boolean }>();
const emit = defineEmits<{ answer: [choice: MaterialChoice] }>();
// Cerrar con la X o Escape es volver al borrador.
const visible = computed({ get: () => props.modelValue, set: (open: boolean) => { if (!open) answer("back"); } });
const lines = computed(() => sortedLines(props.preview?.lines ?? []));
const unknown = computed(() => lines.value.filter((line) => line.uncoveredHow === "NONE").map((line) => line.code));
const q = (value: number) => formatQuantity(value);
const day = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const answer = (choice: MaterialChoice) => emit("answer", choice);
</script>

<style scoped>
.mac-head { margin-bottom: 0.9rem; }
.mac-head strong { font-size: 1.05rem; }
.mac-head p { max-width: 78ch; margin: 0.25rem 0 0; color: var(--p-text-muted-color); }
.mac-table { max-height: min(430px, 50vh); overflow: auto; }
.mac-line { display: block; }
.mac-note { display: block; color: var(--p-text-muted-color); }
.mac-muted { color: var(--p-text-muted-color); }
.mac-short { color: var(--p-red-700); }
.mac-ok { color: var(--p-green-600); }
.mac-foot { margin: 0.7rem 0 0; font-size: 0.9rem; color: var(--p-text-muted-color); }
.dialog-footer .mac-actions { flex-wrap: wrap; }
</style>
