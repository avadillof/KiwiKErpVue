<template>
   
<main v-if="!session" class="login-page">
    <section class="login-shell">

        <aside class="brand-panel">

            <div class="brand-glow brand-glow--top"></div>
            <div class="brand-glow brand-glow--bottom"></div>
            <img src="../../assets/logos/kiwikerp.png" alt="KiwiKERP" class="brand-logo" width="1400" height="312" />

            <div class="brand-copy">

                <span class="brand-eyebrow">
                    {{ PORTAL_BRAND }}
                </span>

                <h1>
                    Tu espacio,<br />
                    siempre conectado.
                </h1>

                <p>
                    Para clientes, proveedores e inspectores: consulta lo
                    que compartimos contigo, envíanos tu documentación y
                    habla directamente con nuestro equipo.
                </p>

            </div>

            <div class="brand-footer">
              <a class="brand-maker" href="https://www.freelandsite.es" target="_blank" rel="noopener noreferrer">
                <span class="brand-maker-text">Desarrollado por FreeLandSite <b>www.freelandsite.es</b></span>
                <img src="../../assets/logos/corporate-light.png" alt="" width="492" height="224" />
              </a>
            </div>

        </aside>

        <section class="access-panel">

            <div v-if="adminSession" class="access-content">

                <div class="access-intro">

                    <h3>
                        Acceso de administrador
                    </h3>

                    <p>
                        Hola {{ adminSession.adminName }}. Elige una persona
                        para ver su Portal.
                    </p>

                </div>

                <IconField>

                    <InputIcon class="pi pi-search" />

                    <InputText
                        v-model="adminQuery"
                        placeholder="Buscar empresa, contacto o correo"
                        autofocus
                        fluid
                    />

                </IconField>

                <p v-if="adminLoading" role="status">
                    <i class="pi pi-spin pi-spinner" /> Cargando…
                </p>

                <p v-else-if="!adminFilteredClients.length" class="access-help">
                    No hay nadie que mostrar.
                </p>

                <div v-else class="admin-clients">

                    <div
                        v-for="client in adminFilteredClients"
                        :key="client.entitieId"
                        class="admin-client"
                    >

                        <strong>{{ client.entitieName }}</strong>

                        <div class="admin-client__contacts">

                            <Button
                                v-for="contact in client.contacts"
                                :key="contact.id"
                                :label="contact.name || contact.email"
                                icon="pi pi-user"
                                severity="secondary"
                                outlined
                                size="small"
                                :loading="impersonating === contact.id"
                                :disabled="impersonating !== null"
                                @click="openClientPortal(contact)"
                            />

                        </div>

                    </div>

                </div>

                <Message
                    v-if="adminError"
                    severity="error"
                    :closable="false"
                    style="margin-top:1rem"
                >
                    {{ adminError }}
                </Message>

                <p class="access-help">

                    <i class="pi pi-shield"></i>

                    Verás el Portal de ese contacto tal como lo ve él, solo para consultar. Queda registrado que has entrado.

                </p>

                <Button
                    label="Salir"
                    icon="pi pi-sign-out"
                    severity="secondary"
                    text
                    size="small"
                    @click="leaveAdmin"
                />

            </div>

            <div v-else class="access-content">

                <header class="company-header">

                    <div class="client-logo-wrap">

                        <img
                            v-if="company.logo && !logoError"
                            :key="company.logo"
                            :src="company.logo"
                            alt="Logotipo de la empresa"
                            class="client-logo"
                            @error="logoError = true"
                        />

                        <i class="pi pi-building client-logo-fallback"></i>

                    </div>

                    <div>

                        <span class="access-eyebrow">
                            Bienvenido
                        </span>

                        <h2>
                            {{ company.name || PORTAL_NAME }}
                        </h2>

                        <p v-if="company.cif">
                            NIF/CIF: {{ company.cif }}
                        </p>

                    </div>

                </header>

                <div v-if="checking" class="access-intro" role="status">
                    <p><i class="pi pi-spin pi-spinner" /> Comprobando tu acceso…</p>
                </div>

                <!-- El enlace vale una vez: se gasta al pulsar, no al abrir el correo. -->
                <div v-else-if="pending" class="access-intro">
                    <h3>{{ owner ? `Enlace de ${owner.name}` : 'Tu enlace está listo' }}</h3>
                    <p v-if="owner?.company"><b>{{ owner.company }}</b></p>
                    <Message v-if="other" severity="warn" icon="pi pi-exclamation-triangle" :closable="false" class="my-3">
                        {{ other.watching ? 'Ahora estás viendo como administrador el Portal de' : 'En este navegador está abierta la sesión de' }}
                        <b>{{ other.name }}</b>{{ other.company ? `, de ${other.company}` : '' }}.
                        Si entras con este enlace, dejarás {{ other.watching ? 'de verlo' : 'esa sesión' }} y pasarás a ser <b>{{ owner?.name }}</b>.
                    </Message>
                    <p>{{ owner ? `Si no eres ${owner.name}, no entres. ` : 'Pulsa para entrar. ' }}{{ linkHelp }}</p>
                    <Button :label="owner ? `Entrar como ${owner.name}` : 'Entrar en el Portal'" icon="pi pi-sign-in" iconPos="right" :autofocus="!other"
                        :loading="entering" class="login-submit mt-3" @click="enter" />
                    <Button v-if="other" :label="`Seguir en el Portal de ${other.name}`" severity="secondary" text fluid class="mt-2"
                        :disabled="entering" @click="stay" />
                </div>

                <!-- El enlace ya no vale y aquí hay alguien dentro: puede no ser la persona del enlace, así que no se entra sin decirlo. -->
                <div v-else-if="inside" class="access-intro">
                    <h3>Este enlace ya no sirve</h3>
                    <p>Se ha usado o ha caducado. En este navegador está abierta la sesión de <b>{{ inside.contactName }}</b>, de {{ inside.entitieName }}.</p>
                    <Button :label="`Continuar como ${inside.contactName}`" icon="pi pi-sign-in" iconPos="right" class="login-submit mt-3" @click="keep" />
                    <Button label="No soy yo: salir y pedir un enlace" severity="secondary" text fluid class="mt-2" @click="notMe" />
                </div>

                <template v-else>
                <div class="access-intro">

                    <h3>
                        Entra en el {{ PORTAL_NAME }}
                    </h3>

                    <p>
                        Introduce tu correo electrónico y te enviaremos
                        un enlace personal para entrar.
                    </p>

                </div>

                <form
                    class="login-form"
                    @submit.prevent="sendLink"
                >

                    <div class="field-group">

                        <label for="portal-email">
                            Correo electrónico
                        </label>

                        <IconField>

                            <InputIcon class="pi pi-envelope" />

                            <InputText
                                id="portal-email"
                                v-model="email"
                                autocomplete="email"
                                placeholder="tu@empresa.com"
                                autofocus
                                fluid
                            />

                        </IconField>

                    </div>

                    <Button
                        type="submit"
                        label="Enviar enlace de acceso"
                        icon="pi pi-send"
                        iconPos="right"
                        :loading="sending"
                        :disabled="!email.trim()"
                        class="login-submit"
                    />

                </form>

                </template>

                <Message
                    v-if="loginMsg"
                    :severity="loginOk ? 'success' : 'error'"
                    :closable="false"
                    style="margin-top:1rem"
                >
                    {{ loginMsg }}
                </Message>

                <Button v-if="retry && !checking" label="Reintentar acceso" icon="pi pi-refresh"
                    class="login-submit" @click="start" />

                <p class="access-help">

                    <i class="pi pi-lock"></i>

                    Tu enlace es personal y sirve una sola vez. No lo reenvíes.

                </p>

            </div>

            <a class="brand-maker brand-maker--compact" href="https://www.freelandsite.es" target="_blank" rel="noopener noreferrer">
              <span class="brand-maker-text">Desarrollado por FreeLandSite <b>www.freelandsite.es</b></span>
              <img src="../../assets/logos/corporate.png" alt="" width="512" height="249" />
            </a>

            <footer class="access-footer">

                <span>{{ PORTAL_BRAND }}</span>

            </footer>

        </section>

    </section>
</main>

    <!-- Otra persona, otra pantalla: no queda nada de la anterior. -->
    <Frm_Main v-else :key="`${session.contactPkid}-${!!session.admin}`" :session="session" :company="company" @logout="logout" @recheck="recheck" />
</template>

<script setup lang="ts">
import { fetchCompanyBrand } from '@/services/companyBrand';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import Button from 'primevue/button';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Frm_Main from './Frm_Main.vue';
import { backendUrl } from '@/services/backendUrl';
import { portalDenied, portalExpired, portalMessage, portalReadOnly } from '@/services/Portal/portalClient';
import { PORTAL_BRAND, PORTAL_NAME } from '@/services/Portal/portalName';
import {
    checkPortalLink,
    forgetOldPortalAccess,
    oldPortalAccess,
    openPortalLink,
    portalAdminSession,
    portalImpersonate,
    portalLogout,
    portalSession,
    requestPortalLink,
    type PortalAccess,
    type PortalAdminContact,
    type PortalAdminSession,
    type PortalSession
} from '@/services/Tasks/portalService';

const route = useRoute();
const router = useRouter();
const toast = useToast();

const session = ref<PortalSession | null>(null);
const company = ref({ name: '', cif: '', logo: '' });
const logoError = ref(false);
const email = ref('');
const sending = ref(false);
const loginMsg = ref('');
const loginOk = ref(false);
/** Se está mirando si hay sesión o si vale el enlace. */
const checking = ref(true);
const entering = ref(false);
/** No se pudo hablar con el servidor: el enlace o la sesión pueden seguir valiendo. */
const retry = ref(false);
/** El enlace del correo, solo en memoria. «pending»: comprobado y a la espera de que pulse Entrar. */
let link = '';
const pending = ref(false);
/** Cuánto le queda al enlace y cuánto dura la sesión son cosas distintas: cada una con lo que dice el servidor. */
const linkHelp = ref('');
/** De quién es el enlace, y quién está dentro ahora si es otra persona. */
const owner = ref<PortalAccess['person']>(null);
const other = ref<PortalAccess['current']>(null);
/** La sesión abierta aquí cuando el enlace recibido ya no vale. */
const inside = ref<PortalSession | null>(null);
function describeLink(access: PortalAccess) {
    owner.value = access.person?.name ? access.person : null;
    other.value = access.current?.name ? access.current : null;
    const left = access.linkMinutes ?? 0;
    const until = left ? new Date(Date.now() + left * 60000) : null;
    const when = until ? until.toLocaleString('es-ES', { ...(until.toDateString() === new Date().toDateString() ? {} : { day: 'numeric', month: 'long' }), hour: '2-digit', minute: '2-digit' }) : '';
    linkHelp.value = `Este enlace sirve una sola vez${when ? ` y caduca a las ${when}`.replace(/a las (\d+ de )/, 'el $1') : ''}. Una vez dentro, tu sesión dura ${access.sessionLife ? `${access.sessionLife} o ` : ''}hasta que salgas.`;
}

const adminSession = ref<PortalAdminSession | null>(null);
const adminQuery = ref('');
const adminLoading = ref(false);
const adminError = ref('');
const impersonating = ref<number | null>(null);

const adminFilteredClients = computed(() => {
    const clients = adminSession.value?.clients ?? [];
    const q = adminQuery.value.trim().toLocaleLowerCase('es');
    if (!q) return clients;
    return clients
        .map((client) => {
            const entityMatch = client.entitieName.toLocaleLowerCase('es').includes(q);
            const contacts = entityMatch
                ? client.contacts
                : client.contacts.filter((contact) =>
                    `${contact.name} ${contact.email}`.toLocaleLowerCase('es').includes(q),
                );
            return { ...client, contacts };
        })
        .filter((client) => client.contacts.length > 0);
});

/** Abre el selector de clientes si hay sesión de administrador. */
async function loadAdmin(): Promise<boolean> {
    adminLoading.value = true;
    adminError.value = '';
    try {
        adminSession.value = await portalAdminSession();
        return true;
    } catch (e: any) {
        // 401: no hay sesión de administrador. 403: aquí no hay vista de administrador.
        if (e?.response?.status !== 401 && e?.response?.status !== 403) throw e;
        adminSession.value = null;
        return false;
    } finally {
        adminLoading.value = false;
    }
}

async function openClientPortal(contact: PortalAdminContact) {
    if (impersonating.value !== null) return;
    impersonating.value = contact.id;
    adminError.value = '';
    try {
        await portalImpersonate(contact.id);
        session.value = await portalSession();
    } catch (e: any) {
        if (e?.response?.status === 401) {
            adminSession.value = null;
            fail('Tu acceso de administrador ha terminado. Pide un enlace nuevo.');
        } else {
            adminError.value = portalMessage(e, 'No se pudo abrir el Portal de ese contacto.');
        }
    } finally {
        impersonating.value = null;
    }
}

async function leaveAdmin() {
    try {
        await portalLogout(true);
        adminSession.value = null;
        loginMsg.value = '';
    } catch {
        adminError.value = 'No se pudo cerrar la sesión. Comprueba la conexión.';
    }
}

function fail(message: string) {
    loginOk.value = false;
    loginMsg.value = message;
}

async function sendLink() {
    sending.value = true;
    loginMsg.value = '';
    try {
        const life = await requestPortalLink(email.value.trim());
        loginOk.value = true;
        loginMsg.value = `Si el correo tiene acceso, recibirás un enlace para entrar. Sirve una sola vez${life ? ` y caduca en ${life}` : ''}.`;
    } catch (e: any) {
        fail(portalMessage(e, 'No se pudo solicitar el enlace.'));
    } finally {
        sending.value = false;
    }
}

/** Saca el enlace de la dirección en cuanto se lee, para que no quede en el historial ni en una captura. Conserva a qué apartado iba. */
async function takeLink() {
    const hash = new URLSearchParams(route.hash.replace(/^#/, ''));
    const old = route.query.token ?? route.query.adminToken;
    const found = hash.get('acceso') || (typeof old === 'string' ? old : '');
    if (!found) return;
    link = found;
    const query: Record<string, string> = {};
    for (const key of ['section', 'version']) {
        const value = hash.get(key) ?? route.query[key];
        if (typeof value === 'string' && value) query[key] = value;
    }
    await router.replace({ name: 'Portal', query });
}

/** Entra con la sesión que ya haya en este navegador. */
async function resume(): Promise<boolean> {
    try {
        session.value = await portalSession();
        return true;
    } catch (e: any) {
        if (e?.response?.status !== 401) throw e;
        return loadAdmin();
    }
}

async function start() {
    checking.value = true;
    retry.value = false;
    pending.value = false;
    inside.value = null;
    loginMsg.value = '';
    try {
        if (link) {
            try {
                const access = await checkPortalLink(link);
                if (!access.open) {
                    describeLink(access);
                    pending.value = true;
                    return;
                }
                link = '';
                if (access.admin ? await loadAdmin() : await resume()) return;
            } catch (e: any) {
                if (e?.response?.status !== 410) throw e;
                link = '';
                // Enlace gastado, pero puede que haya una sesión abierta aquí. Si no es la suya, tiene que saber de quién es.
                inside.value = await portalSession().catch((e2: any) => { if (e2?.response?.status !== 401) throw e2; return null; });
                if (!inside.value && !(await loadAdmin())) fail(portalMessage(e, 'Este enlace ya se ha usado o ha caducado. Pide uno nuevo.'));
                return;
            }
        }
        if (await resume()) return;
        // Quien ya estaba dentro antes del cambio pasa a la sesión nueva sin pedir otro enlace.
        for (const old of oldPortalAccess()) {
            try {
                await openPortalLink(old);
            } catch (e: any) {
                if (e?.response?.status !== 410) throw e;
            }
        }
        if (oldPortalAccess().length) {
            forgetOldPortalAccess();
            await resume();
        }
    } catch (e: any) {
        if (e?.response?.status === 403) {
            fail(portalMessage(e, 'El Portal no está disponible en este momento.'));
        } else {
            retry.value = true;
            fail('No se pudo conectar con el Portal. Tu acceso se conserva; reintenta en un momento.');
        }
    } finally {
        checking.value = false;
    }
}

/** No usa el enlace: vuelve a la sesión que ya tenía. */
async function stay() {
    link = '';
    await start();
}
function keep() {
    session.value = inside.value;
    inside.value = null;
}
async function notMe() {
    session.value = null;
    try {
        await portalLogout();
        inside.value = null;
    } catch {
        toast.add({ severity: 'error', summary: 'No se pudo cerrar la sesión', detail: 'Comprueba la conexión e inténtalo de nuevo.', life: 5000 });
    }
}

async function enter() {
    if (!link || entering.value) return;
    entering.value = true;
    loginMsg.value = '';
    try {
        const access = await openPortalLink(link);
        link = '';
        forgetOldPortalAccess();
        if (access.admin) await loadAdmin();
        else session.value = await portalSession();
        pending.value = false;
    } catch (e: any) {
        if (e?.response?.status === 410) {
            link = '';
            pending.value = false;
            fail(portalMessage(e, 'Este enlace ya se ha usado o ha caducado. Pide uno nuevo.'));
        } else if (!link) {
            // El enlace ya se cambió por la sesión: basta con volver a leerla.
            pending.value = false;
            retry.value = true;
            fail('No se pudo conectar con el Portal. Reintenta en un momento.');
        } else {
            fail(portalMessage(e, 'No se pudo conectar con el Portal. Inténtalo de nuevo.'));
        }
    } finally {
        entering.value = false;
    }
}

async function logout(reason?: string) {
    const admin = !!session.value?.admin;
    if (reason !== 'expired') {
        try {
            await portalLogout();
        } catch {
            toast.add({ severity: 'error', summary: 'No se pudo cerrar la sesión', detail: 'Comprueba la conexión e inténtalo de nuevo.', life: 5000 });
            return;
        }
    }
    session.value = null;
    loginMsg.value = '';
    await router.replace({ name: 'Portal' });
    // El administrador vuelve al selector de clientes, no al acceso.
    if (admin && (await loadAdmin().catch(() => false))) return;
    if (reason === 'expired') fail('Tu sesión ha terminado. Pide un enlace nuevo.');
}

/** Vuelve a preguntar qué puede ver. Si le han retirado todo, el servidor ya no reconoce la sesión y sale. */
let checkingAccess = false;
async function recheck() {
    if (!session.value || checkingAccess) return;
    checkingAccess = true;
    try {
        const now = await portalSession();
        if (session.value && JSON.stringify(now) !== JSON.stringify(session.value)) {
            // En otra pestaña se ha entrado con el enlace de otra persona: la sesión del navegador es una sola.
            if (now.contactPkid !== session.value.contactPkid) toast.add({ severity: 'warn', summary: `Ahora estás como ${now.contactName}`, detail: 'Se ha entrado con otro enlace en este navegador.', life: 8000 });
            session.value = now;
        }
    } catch (e: any) {
        // 401 ya lo atiende portalExpired. 403: el Portal entero está cerrado.
        if (e?.response?.status === 403) void logout('expired');
    } finally {
        checkingAccess = false;
    }
}
watch(portalDenied, () => void recheck());

watch(session, (now) => { portalReadOnly.value = !!now?.admin; }, { flush: 'sync' });
// El servidor lo dice en cualquier petición: sesión caducada o acceso retirado.
watch(portalExpired, () => {
    if (session.value) void logout('expired');
});
watch(() => route.hash, async (hash) => {
    if (!hash.includes('acceso=')) return;
    await takeLink();
    session.value = null;
    adminSession.value = null;
    void start();
});

/** Nada del Portal sale en la dirección de procedencia que el navegador da a otras webs. */
const title = document.title;
document.title = PORTAL_BRAND;
const referrer = document.createElement('meta');
referrer.name = 'referrer';
referrer.content = 'no-referrer';
document.head.appendChild(referrer);
onUnmounted(() => {
    referrer.remove();
    document.title = title;
    portalReadOnly.value = false;
});

onMounted(async () => {
    await takeLink();
    void loadCompany();
    void start();
});

async function loadCompany() {
    try {
        const data = await fetchCompanyBrand();
        const logoSource = data.urlLogoCompany || backendUrl('/base/logo.png');
        company.value = {
            name: data.nameCompany || '',
            cif: data.cifCompany || '',
            logo: `${logoSource}${logoSource.includes('?') ? '&' : '?'}t=${Date.now()}`
        };
    } catch {
        /* mantiene valores por defecto */
    }
}
</script>


<style scoped>
/* El nombre del Portal se lee como está escrito. */
.brand-eyebrow {
    letter-spacing: .02em;
    text-transform: none;
}
.admin-clients {
    margin-top: 1rem;
    display: flex;
    flex-direction: column;
    gap: .75rem;
    max-height: 46vh;
    overflow-y: auto;
}
.admin-client {
    border: 1px solid #e2e7d1;
    border-radius: 8px;
    padding: .75rem .9rem;
}
.admin-client strong {
    display: block;
    margin-bottom: .5rem;
}
.admin-client__contacts {
    display: flex;
    flex-wrap: wrap;
    gap: .5rem;
}
</style>
