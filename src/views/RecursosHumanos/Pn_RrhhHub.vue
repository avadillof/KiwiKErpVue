<template>
  <main class="hr-page">
    <header class="hr-header">
      <div class="hr-title">
        <div class="hr-icon"><i class="pi pi-users"></i></div>
        <div>
          <span class="hr-breadcrumb">KiwiKERP / Recursos Humanos</span>
          <h1>Recursos Humanos</h1>
          <p>Maestro común de empleados, turnos y calendarios laborales.</p>
        </div>
      </div>
      <nav class="hr-nav" aria-label="Navegación">
        <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" />
      </nav>
    </header>

    <section class="hr-hub-grid" aria-label="Recursos Humanos">
      <button v-if="canView" type="button" class="hr-card" @click="router.push({ name: 'RrhhEmpleados' })">
        <span class="hr-icon"><i class="pi pi-id-card"></i></span>
        <span><strong>Empleados</strong><small>Fichas, estado laboral, centro, usuario ERP e indisponibilidades.</small></span>
      </button>
      <button v-if="canView" type="button" class="hr-card" @click="router.push({ name: 'RrhhTurnos' })">
        <span class="hr-icon"><i class="pi pi-clock"></i></span>
        <span><strong>Turnos de trabajo</strong><small>Plantillas semanales con tramos, pausas y turnos de noche.</small></span>
      </button>
      <button v-if="canView" type="button" class="hr-card" @click="router.push({ name: 'RrhhCalendarios' })">
        <span class="hr-icon"><i class="pi pi-calendar"></i></span>
        <span><strong>Calendarios laborales</strong><small>Festivos por año y centro, con copia del año anterior como borrador.</small></span>
      </button>
      <p v-if="!canView" class="hr-empty">No tienes permiso para consultar Recursos Humanos.</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import "./rrhh.css";

const router = useRouter();
const security = useSecurityStore();
const canView = computed(() => security.hasPermission(PERM.HR_VIEW));
</script>
