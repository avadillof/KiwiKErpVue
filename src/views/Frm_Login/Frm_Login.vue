<template>
  <Frm_TpvAccess v-if="$route.query.access === 'tpv' && $route.query.mode !== 'admin'" />
  <main v-else class="login-page">
    <section class="login-shell">
      <aside class="brand-panel">
        <div class="brand-glow brand-glow--top"></div>
        <div class="brand-glow brand-glow--bottom"></div>
        <img src="../../assets/logos/kiwikerp.png" alt="KiwiKERP" class="brand-logo" width="1400" height="312" />

        <div class="brand-copy">
          <span class="brand-eyebrow">Sistema integrado de gestión</span>
          <h1>Tu empresa,<br />mejor conectada.</h1>
          <p><strong>Vende, compra, fabrica y entrega.</strong> Con el almacén, la calidad, la planificación y la facturación en un solo sitio.</p>
        </div>

        <div class="brand-footer">
          <a class="brand-maker" href="https://www.freelandsite.es" target="_blank" rel="noopener noreferrer">
            <span class="brand-maker-text">Desarrollado por FreeLandSite <b>www.freelandsite.es</b></span>
            <img src="../../assets/logos/corporate-light.png" alt="" width="492" height="224" />
          </a>
        </div>
      </aside>

      <section class="access-panel">
        <div class="access-content">
          <header class="company-header">
            <div class="client-logo-wrap">
              <img v-if="dataEmpresa.txtLogoEmpresa" :key="dataEmpresa.txtLogoEmpresa"
                :src="dataEmpresa.txtLogoEmpresa" alt="Logotipo de la empresa"
                class="client-logo" @error="handleImageError" />
              <i class="pi pi-building client-logo-fallback"></i>
            </div>
            <div>
              <span class="access-eyebrow">Bienvenido</span>
              <h2>{{ dataEmpresa.txtnombreEmpresa || 'Acceso a KiwiKERP' }}</h2>
              <p v-if="dataEmpresa.txtCifEmpresa">NIF/CIF: {{ dataEmpresa.txtCifEmpresa }}</p>
            </div>
          </header>

          <div class="access-intro">
            <h3>Inicia sesión</h3>
            <p>Introduce tus credenciales para acceder a tu espacio de trabajo.</p>
          </div>

          <form class="login-form" @submit.prevent="handleLogin">
            <div class="field-group">
              <label for="user">Usuario</label>
              <IconField>
                <InputIcon class="pi pi-user" />
                <InputText id="user" v-model="loginData.username" autocomplete="username" placeholder="Tu usuario"
                  :autofocus="!loginData.username" fluid />
              </IconField>
            </div>

            <div class="field-group">
              <div class="password-label"><label for="pass">Contraseña</label><button type="button"
                  @click="handleForgotPassword">¿Has olvidado tu contraseña?</button></div>
              <Password inputId="pass" v-model="loginData.password" autocomplete="current-password"
                placeholder="Tu contraseña" :feedback="false" toggleMask fluid :autofocus="!!loginData.username" />
            </div>

            <Button type="submit" label="Acceder a KiwiKERP" icon="pi pi-arrow-right" iconPos="right"
              :loading="isLoading" class="login-submit" />
          </form>

          <p v-if="$route.query.access === 'tpv' && $route.query.mode === 'admin'" class="access-help">
            <router-link :to="{ name: 'Login', query: { access: 'tpv' } }">Volver al acceso TPV</router-link>
          </p>

          <p class="access-help"><i class="pi pi-lock"></i> Tus credenciales se envían mediante una conexión segura.</p>
        </div>

        <a class="brand-maker brand-maker--compact" href="https://www.freelandsite.es" target="_blank" rel="noopener noreferrer">
          <span class="brand-maker-text">Desarrollado por FreeLandSite <b>www.freelandsite.es</b></span>
          <img src="../../assets/logos/corporate.png" alt="" width="512" height="249" />
        </a>

        <footer class="access-footer">
          <span>KiwiKERP</span><span class="footer-dot" v-if="versionLabel"></span><span v-if="versionLabel" :title="`Imagen Front ${frontVersion} · Imagen Back ${backVersion}`">{{ versionLabel }}</span>
        </footer>
      </section>
    </section>
  </main>

  <ForgotPasswordDialog v-if="$route.query.access !== 'tpv'" v-model:visible="isForgotPasswordVisible" />
</template>

<script setup lang="ts">
import { loginController } from '../../services/Frm_Login/Frm_LoginController.ts';
import ForgotPasswordDialog from './Frm_ResetPassword.vue';
import Frm_TpvAccess from './Frm_TpvAccess.vue';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import Button from 'primevue/button';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';

const {
  loginData,
  isLoading,
  frontVersion,
  backVersion,
  versionLabel,
  handleLogin,
  dataEmpresa,
  handleForgotPassword,
  isForgotPasswordVisible,
  handleImageError
} = loginController();
</script>
