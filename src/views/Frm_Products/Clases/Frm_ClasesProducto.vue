<script setup lang="ts">
import { useRouter } from "vue-router";
import Button from "primevue/button";
import ClasesProducto from "./ClasesProducto.vue";

const router = useRouter();
</script>

<template>
  <main class="maintenance-page">
    <header class="page-header">
      <div class="page-heading">
        <div class="page-icon"><i class="pi pi-sitemap"></i></div>
        <div>
          <span class="breadcrumb">Configuración / Productos</span>
          <h1>Clases de producto</h1>
          <p>Qué es cada artículo y qué características técnicas lleva. Para fabricar hace falta una clase más concreta que «Producto».</p>
        </div>
      </div>
      <nav class="header-actions" aria-label="Navegación">
        <Button label="Ajustes" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'Frm_Ajustes', query: { tab: '3' } })" />
        <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" />
      </nav>
    </header>
    <ClasesProducto page />
  </main>
</template>

<style scoped>
.maintenance-page { display: flex; flex-direction: column; box-sizing: border-box; width: 100%; height: calc(100dvh - 66px); min-height: 560px; padding: 18px 16px 72px; background: rgba(247, 248, 250, 0.58); }
.page-header { position: relative; isolation: isolate; overflow: hidden; display: flex; flex: none; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 14px; padding: 15px 20px; border: 1px solid #e3e8d2; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.page-header::after { content: ""; position: absolute; z-index: -1; width: 300px; height: 300px; right: 20px; top: 50%; transform: translateY(-50%); background: url('/logos/logo512.png') center/contain no-repeat; filter: grayscale(1); opacity: 0.075; pointer-events: none; }
.page-heading { display: flex; align-items: center; gap: 14px; min-width: 0; }
.page-icon { display: grid; flex: 0 0 auto; width: 50px; height: 50px; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #b1d70e, #719808); box-shadow: 0 7px 15px rgba(113, 152, 8, 0.22); }
.page-icon i { font-size: 1.3rem; }
.breadcrumb { color: #6b7585; font-size: 0.8rem; font-weight: 700; }
.page-heading h1 { margin: 3px 0 2px; color: #202939; font-size: 1.38rem; }
.page-heading p { margin: 0; color: #6b7585; font-size: 0.92rem; }
.header-actions { display: flex; align-items: center; gap: 3px; }
@media (max-width: 700px) { .maintenance-page { padding: 12px 10px 66px; } .page-header { padding: 12px; } .page-heading p, .header-actions :deep(.p-button-label) { display: none; } }
</style>
