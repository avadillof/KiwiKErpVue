<template>
  <Dialog v-model:visible="visible" modal header="¿Has olvidado tu contraseña?" :style="{ width: 'min(420px, 94vw)' }"
    class="kiwik-dialog" :draggable="false">
    <form class="reset-container" @submit.prevent="step === 'email' ? requestCode() : confirm()">
      <div class="reset-header">
        <div class="icon-circle">
          <i :class="step === 'email' ? 'pi pi-lock' : 'pi pi-envelope'"></i>
        </div>
        <p v-if="step === 'email'" class="reset-subtitle">
          Escribe el correo de tu usuario y te enviaremos un código para elegir otra contraseña.
        </p>
        <p v-else class="reset-subtitle">
          Si <b>{{ username }}</b> es el correo de un usuario, le llegará un código en unos minutos. Vale 15 minutos.
        </p>
      </div>

      <FloatLabel v-if="step === 'email'" variant="on" class="w-full">
        <InputText id="rec_user" v-model="username" type="email" autocomplete="email" class="w-full" autofocus />
        <label for="rec_user">Correo electrónico</label>
      </FloatLabel>

      <div v-else class="flex flex-column gap-3 w-full">
        <FloatLabel variant="on" class="w-full">
          <InputText id="rec_code" v-model="code" maxlength="10" autocomplete="one-time-code" class="w-full rec-code" autofocus />
          <label for="rec_code">Código del correo</label>
        </FloatLabel>
        <FloatLabel variant="on" class="w-full">
          <Password v-model="password" inputId="rec_pass" maxlength="72" toggleMask :feedback="false" fluid :inputProps="{ autocomplete: 'new-password' }" />
          <label for="rec_pass">Contraseña nueva (mínimo {{ MIN_PASSWORD }} caracteres)</label>
        </FloatLabel>
        <div>
          <FloatLabel variant="on" class="w-full">
            <Password v-model="repeated" inputId="rec_again" maxlength="72" toggleMask :feedback="false" fluid :invalid="mismatch" :inputProps="{ autocomplete: 'new-password' }" />
            <label for="rec_again">Repite la contraseña</label>
          </FloatLabel>
          <small v-if="mismatch" class="block mt-1 rec-error">Las contraseñas no coinciden.</small>
        </div>
      </div>

      <Message v-if="error" severity="error" class="w-full" :closable="false">{{ error }}</Message>

      <div class="kiwik-separator w-full"></div>
      <div class="flex justify-content-end gap-2 w-full">
        <Button v-if="step === 'code'" type="button" label="Pedir otro código" severity="secondary" text :disabled="loading" @click="step = 'email'" />
        <Button v-if="step === 'email'" type="submit" label="Enviar código" icon="pi pi-send" :loading="loading" />
        <Button v-else type="submit" label="Cambiar contraseña" icon="pi pi-check" :loading="loading" :disabled="!ready" />
      </div>
    </form>
  </Dialog>
</template>

<script setup lang="ts">
import { type Ref } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import FloatLabel from 'primevue/floatlabel';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Password from 'primevue/password';
import { MIN_PASSWORD, useForgotPasswordController } from '../../services/Frm_Login/Frm_ResetPasswordController.ts';

const visible = defineModel<boolean>('visible');
const { step, username, code, password, repeated, error, loading, ready, mismatch, requestCode, confirm } = useForgotPasswordController(visible as Ref<boolean>);
</script>

<style scoped>
.rec-code { letter-spacing: 0.15em; text-transform: uppercase; }
.rec-error { color: var(--p-red-600); }
</style>
