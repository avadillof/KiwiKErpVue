import { backendUrl } from '@/services/backendUrl';
import { computed, ref, watch, type Ref } from 'vue';
import { useToast } from 'primevue/usetoast';
import { useCompanyStore } from '../../stores/companyStore';

export const MIN_PASSWORD = 8;

/** Recuperar el acceso en dos pasos: pedir un código al correo y elegir con él otra contraseña. */
export function useForgotPasswordController(isVisibleRef: Ref<boolean>) {
    const step = ref<'email' | 'code'>('email');
    const loading = ref(false);
    const username = ref('');
    const code = ref('');
    const password = ref('');
    const repeated = ref('');
    const error = ref('');
    const toast = useToast();
    const companyStore = useCompanyStore();

    const ready = computed(() => code.value.replace(/[\s-]/g, '').length === 8 && password.value.length >= MIN_PASSWORD && password.value === repeated.value);
    const mismatch = computed(() => repeated.value.length > 0 && password.value !== repeated.value);

    watch(isVisibleRef, () => {
        step.value = 'email';
        code.value = password.value = repeated.value = error.value = '';
    });

    async function send(path: string, body: Record<string, string>): Promise<boolean> {
        loading.value = true;
        error.value = '';
        try {
            const response = await fetch(backendUrl(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            if (response.ok) return true;
            error.value = response.status === 400 ? await response.text() : 'No se ha podido completar. Inténtalo de nuevo.';
        } catch {
            error.value = 'No hay conexión con el servidor.';
        } finally {
            loading.value = false;
        }
        return false;
    }

    async function requestCode() {
        if (!username.value.includes('@')) {
            error.value = 'Escribe el correo de tu usuario.';
            return;
        }
        if (await send('/WebPasswordRecovery', { email: username.value.trim() })) step.value = 'code';
    }

    async function confirm() {
        if (!ready.value) return;
        if (await send('/WebPasswordRecoveryConfirm', { email: username.value.trim(), code: code.value, password: password.value })) {
            toast.add({ severity: 'success', summary: 'Contraseña cambiada', detail: 'Ya puedes entrar con la nueva.', life: companyStore.companyInfo.toastDuration ?? 4000 });
            isVisibleRef.value = false;
        }
    }

    return { step, username, code, password, repeated, error, loading, ready, mismatch, requestCode, confirm };
}
