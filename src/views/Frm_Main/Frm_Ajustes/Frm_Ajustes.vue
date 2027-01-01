<template>
  <main class="settings-page ajustes-page" :class="{ 'settings-page--natural-height': activeTab === '5' }">
    <header class="settings-header">
      <div class="settings-title">
        <div class="settings-icon"><i class="pi pi-cog"></i></div>
        <div>
          <span class="breadcrumb">KiwiKERP / Administración</span>
          <h1>Configuración del sistema</h1>
          <p>Empresa, preferencias, usuarios, inteligencia artificial, salvaguarda de datos y datos maestros de la plataforma.</p>
        </div>
      </div>
      <Button label="Inicio" icon="pi pi-home" text severity="secondary" @click="volverAlDashboard" />
    </header>

    <Tabs v-model:value="activeTab">
      <TabList>
        <Tab v-if="can(PERM.SYS_COMPANY)" value="0"><i class="pi pi-building"></i><span>Empresa</span></Tab>
        <Tab v-if="can(PERM.SYS_COMPANY)" value="1"><i class="pi pi-sliders-h"></i><span>Preferencias</span></Tab>
        <Tab v-if="aiAuth.user?.admin" value="6"><i class="pi pi-th-large"></i><span>Módulos</span></Tab>
        <Tab v-if="can(PERM.SYS_USERS)" value="2"><i class="pi pi-users"></i><span>Usuarios</span></Tab>
        <Tab v-if="canAny([PERM.SYS_BANK, PERM.SYS_TAX, PERM.CERT_ACCESS, PERM.PROD_FAMILIES_NAV, PERM.PROD_MASTER_EDIT])" value="3"><i class="pi pi-database"></i><span>Datos maestros</span></Tab>
        <Tab v-if="can(PERM.SYS_TECH)" value="4"><i class="pi pi-sparkles"></i><span>Inteligencia artificial</span></Tab>
        <Tab v-if="can(PERM.SYS_TECH)" value="5"><i class="pi pi-shield"></i><span>Salvaguarda de datos</span></Tab>
      </TabList>

      <TabPanels>
        <TabPanel v-if="can(PERM.SYS_COMPANY)" value="0">
          <div class="grid settings-company-layout">
            <div class="col-12 lg:col-3 pr-0 lg:pr-4">
              <div
                class="company-brand-card border-round border-1 surface-border p-4 flex flex-column align-items-center justify-content-center">

                <img v-if="formData.urlLogo" :key="formData.urlLogo" :src="formData.urlLogo"
                  class="company-logo" @error="handleImageError" @load="handleImageLoad" />

                <i v-else class="pi pi-image text-5xl text-400 mb-3"></i>

                <FileUpload mode="basic" name="logo" accept="image/png, image/jpeg" :maxFileSize="1000000"
                  @select="onUploadLogo" chooseLabel="Cambiar Logo" class="mt-3" />
              </div>

              <div class="mt-4">
                <FloatLabel variant="in">
                  <InputText v-model="formData.sloganCompany" id="slogan" maxlength="500" class="w-full" size="small" />
                  <label for="slogan">Eslogan</label>
                </FloatLabel>
              </div>
            </div>

            <div class="col-12 lg:col-9 mt-4 lg:mt-0">
              <div class="company-sections p-5 surface-50 border-round border-1 surface-border">
                <div class="settings-form-section bg-white p-4 border-round-md shadow-sm border-1 surface-border mb-4">
                  <h5 class="text-primary mt-0 mb-4 flex align-items-center gap-2">
                    <i class="pi pi-building"></i> Datos Básicos
                  </h5>
                  <div class="grid">

                    <div class="col-12 md:col-4 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.nameCompany" maxlength="300" id="entitie" class="w-full"
                          size="small" /><label for="entitie">Nombre Entidad</label>
                      </FloatLabel>
                    </div>



                    <div class="col-12 md:col-2 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.cifCompany" id="cif" maxlength="500" class="w-full" size="small" />
                        <label for="cif">NIF/CIF</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-4 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.email" id="email" maxlength="255" class="w-full" size="small" />
                        <label for="email">Email</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-2 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.phone" id="phone" maxlength="50" class="w-full" size="small" />
                        <label for="phone">Teléfono</label>
                      </FloatLabel>
                    </div>
                  </div>
                </div>

                <div class="settings-form-section bg-white p-4 border-round-md shadow-sm border-1 surface-border mb-4">
                  <h5 class="text-primary mt-0 mb-4 flex align-items-center gap-2">
                    <i class="pi pi-map-marker"></i> Dirección Fiscal
                  </h5>
                  <div class="grid">
                    <div class="col-12 md:col-6 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.address" id="address" maxlength="500" class="w-full"
                          size="small" /><label for="address">Calle / Avenida</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-2 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.addressNumber" id="addressNumber" maxlength="20" class="w-full"
                          size="small" />
                        <label for="addressNumber">Número</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-4 mb-2">
                      <FloatLabel variant="in">
                        <Select v-model="formData.province" inputId="province" :options="provincias"
                          optionLabel="nombre" optionValue="nombre" class="w-full province-select" size="small" filter />
                        <label for="province">Provincia</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-2 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.zipCode" id="zipCode" maxlength="20" class="w-full" size="small" />
                        <label for="zipCode">CP</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-4 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.city" id="city" maxlength="200" class="w-full" size="small" />
                        <label for="city">Localidad</label>
                      </FloatLabel>
                    </div>
                  </div>
                </div>



                <div class="settings-form-section bg-white p-4 border-round-md shadow-sm border-1 surface-border mb-4">
                  <div class="flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
                    <h5 class="text-primary m-0 flex align-items-center gap-2">
                      <i class="pi pi-envelope"></i> Configuración SMTP
                    </h5>
                    <Button label="Verificar conexión" icon="pi pi-check-circle" severity="secondary" outlined
                      size="small" :loading="testingSmtp" :disabled="loading || !isAdmin" @click="testSmtpConnection" />
                  </div>
                  <Message v-if="!isAdmin" severity="info" :closable="false" class="mb-4">El servidor de correo solo lo cambia un administrador: por él salen los códigos para recuperar el acceso.</Message>


                  <div class="grid">
                    <div class="col-12 md:col-3 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.smtpServer" id="smtpServer" :disabled="!isAdmin" class="w-full" size="small" /><label
                          for="smtpServer">Servidor SMTP</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-2 mb-2">
                      <FloatLabel variant="in">
                        <InputNumber v-model="formData.smtpPort" id="smtpPort" :disabled="!isAdmin" :useGrouping="false" class="w-full"
                          size="small" /><label for="smtpPort">Puerto</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-4 mb-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.smtpUser" id="smtpUser" :disabled="!isAdmin" class="w-full" size="small" /><label
                          for="smtpUser">Usuario SMTP</label>
                      </FloatLabel>
                    </div>

                    <div class="col-12 md:col-3 mb-1">
                      <FloatLabel variant="in">
                        <Password v-model="formData.smtpPasswordCountSmtp" id="smtpPasswordUser" :disabled="!isAdmin" class="w-full"
                          size="small" toggleMask /><label for="smtpPasswordUser">Password</label>
                      </FloatLabel>
                    </div>


                    <div class="col-12 grid grid-nogutter gap-2 mb-2">
                      <div class="col setting-toggle border-1 surface-border border-round px-3 flex align-items-center h-3rem">
                        <Checkbox v-model="formData.smtpAuth" id="smtpAuth" :disabled="!isAdmin" binary size="small" />
                        <label for="smtpAuth" class="ml-2 font-medium text-sm">SMTP Auth</label>
                      </div>
                      <div class="col setting-toggle border-1 surface-border border-round px-3 flex align-items-center h-3rem">
                        <Checkbox v-model="formData.starttlsEnable" id="starttlsEnable" :disabled="!isAdmin" binary size="small" />
                        <label for="starttlsEnable" class="ml-2 font-medium text-sm">StartTLS Enable</label>
                      </div>
                      <div class="col setting-toggle border-1 surface-border border-round px-3 flex align-items-center h-3rem">
                        <Checkbox v-model="formData.starttlsRequired" id="starttlsRequired" :disabled="!isAdmin" binary size="small" />
                        <label for="starttlsRequired" class="ml-2 font-medium text-sm">StartTLS Required</label>
                      </div>
                    </div>

                    <div class="col-12 md:col-6 mt-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.sslProtocols" id="sslProtocols" :disabled="!isAdmin" class="w-full" size="small" />
                        <label for="sslProtocols">SSL Protocols</label>
                      </FloatLabel>
                    </div>
                    <div class="col-12 md:col-6 mt-2">
                      <FloatLabel variant="in">
                        <InputText v-model="formData.mailSender" id="mailSender" class="w-full" size="small" /><label
                          for="mailSender">Email Remitente (System)</label>
                      </FloatLabel>
                    </div>
                  </div>
                </div>

                <div class="settings-form-section bg-white settings-section-last p-4 border-round-md shadow-sm border-1 surface-border mb-4">
                  <h5 class="text-primary mt-0 mb-4 flex align-items-center gap-2">
                    <i class="pi pi-shield"></i> Configuración Legal (RGPD)
                  </h5>
                  <div class="grid">
                    <div class="col-12">
                      <Textarea v-model="formData.reportRgpd" id="rgpdText" class="w-full pt-4" rows="6" autoResize />
                      <Message variant="simple" icon="pi pi-bell" severity="warn" size="small">
                        Texto de Protección de Datos (RGPD).
                      </Message>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </TabPanel>

        <TabPanel v-if="can(PERM.SYS_COMPANY)" value="1">
          <div class="preferences-layout">
            <div class="settings-form-section settings-form-section--preference">
              <h5 class="text-primary mt-0 mb-4 flex align-items-center gap-2">
                <i class="pi pi-desktop"></i> Preferencias de Interfaz
              </h5>
              <div class="grid">
                <div class="col-12 md:col-5 xl:col-4">
                  <FloatLabel variant="in">
                    <InputNumber v-model="formData.toastDuration" id="toastDuration" class="w-full" size="small"
                      :step="500" suffix=" ms" />
                    <label for="toastDuration">Tiempo duración del Toast (ms)</label>
                  </FloatLabel>
                </div>
              </div>
            </div>

            <div class="settings-form-section settings-form-section--preference">
              <h5 class="text-primary mt-0 mb-4 flex align-items-center gap-2">
                <i class="pi pi-table"></i> Persistencia / Base de datos
              </h5>

              <div class="flex flex-column gap-1">
                <div class="col-12 md:col-5 xl:col-4 mt-0">
                  <FloatLabel variant="in">
                    <InputNumber v-model="formData.paginationTable" id="paginationTable" class="w-full" size="small"
                      :step="500" suffix=" registros" />
                    <label for="paginationTable">Cantidad de registros por Página</label>
                  </FloatLabel>
                </div>
              </div>
            </div>

            <div v-if="aiAuth.user?.admin" class="settings-form-section settings-form-section--preference">
              <h5 class="text-primary mt-0 mb-4 flex align-items-center gap-2">
                <i class="pi pi-folder-open"></i> Repositorio documental
              </h5>
              <div class="grid">
                <div class="col-12 md:col-8">
                  <FloatLabel variant="in">
                    <InputText v-model="formData.documentRoot" id="documentRoot" maxlength="1000" class="w-full"
                      size="small" :disabled="documentRootManaged" />
                    <label for="documentRoot">Ruta raíz de documentos</label>
                  </FloatLabel>
                </div>
              </div>
              <div class="document-root-warning" :class="{ 'document-root-managed': documentRootManaged }">
                <i :class="documentRootManaged ? 'pi pi-cloud' : 'pi pi-exclamation-triangle'"></i>
                <span v-if="documentRootManaged">Esta ruta pertenece a {{ deploymentLabel }} y está administrada por la infraestructura. Se muestra como información y no puede modificarse desde KiwiKERP.</span>
                <span v-else>Esta ruta contiene documentos históricos, facturas, adjuntos, imágenes y logotipos. Cambiarla no mueve los archivos existentes. Después de guardarla, reinicia el servidor de KiwiKERP para que las imágenes y los documentos se publiquen desde la nueva ubicación. Conserva la ruta anterior hasta comprobar que todo funciona correctamente.</span>
              </div>
            </div>
          </div>

        </TabPanel>

        <TabPanel v-if="aiAuth.user?.admin" value="6">
          <ApplicationModulesPanel v-if="activeTab === '6'" />
        </TabPanel>

        <TabPanel v-if="can(PERM.SYS_USERS)" value="2">
          <section class="users-tab">
            <UsuariosTabla @edit="openUserDialog" />
          </section>
        </TabPanel>



        <TabPanel v-if="canAny([PERM.SYS_BANK, PERM.SYS_TAX, PERM.CERT_ACCESS, PERM.PROD_FAMILIES_NAV, PERM.PROD_MASTER_EDIT])" value="3">
          <section class="master-data">
            <div class="master-data-header">
              <div>
                <span class="master-eyebrow">Catálogos compartidos</span>
                <h2>Datos maestros</h2>
                <p>Configura la información utilizada de forma común por los distintos módulos de KiwiKERP.</p>
              </div>
              <div class="master-summary"><i class="pi pi-database"></i><strong>{{ masterCount }}</strong><span>catálogos</span></div>
            </div>

            <div class="master-grid">
              <button v-if="can(PERM.SYS_BANK)" type="button" class="master-card master-card--family" @click="router.push({name:'BankAccounts'})">
                <span class="master-icon"><i class="pi pi-building-columns"></i></span>
                <span class="master-copy"><strong>Cuentas bancarias</strong><small>Cuentas para compras y ventas, con comprobación del formato y control del IBAN.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>
              <button v-if="can(PERM.SYS_TAX)" type="button" class="master-card master-card--tax" @click="openSalesTax">
                <span class="master-icon"><i class="pi pi-percentage"></i></span>
                <span class="master-copy"><strong>Impuestos</strong><small>Tipos impositivos aplicables a productos, servicios, compras y ventas.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>

              <button v-if="can(PERM.CERT_ACCESS)" type="button" class="master-card master-card--certificate" @click="openCertificates">
                <span class="master-icon"><i class="pi pi-shield"></i></span>
                <span class="master-copy"><strong>Certificados digitales</strong><small>Firma electrónica e integración con la Agencia Tributaria y Veri*Factu.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>

              <button v-if="aiAuth.user?.admin" type="button" class="master-card master-card--certificate" @click="router.push({name:'IntegrationKeys'})">
                <span class="master-icon"><i class="pi pi-key"></i></span>
                <span class="master-copy"><strong>Claves de programas</strong><small>Una clave limitada, con caducidad, para cada programa o equipo externo.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>

              <button v-if="aiAuth.user?.admin" type="button" class="master-card master-card--certificate" @click="router.push({name:'SecurityTransition'})">
                <span class="master-icon"><i class="pi pi-lock"></i></span>
                <span class="master-copy"><strong>Permisos obligatorios</strong><small>Qué le falta a cada usuario y programa antes de exigir los permisos.</small></span>
                <span class="master-action">Revisar <i class="pi pi-arrow-right"></i></span>
              </button>

            </div>

            <h3 v-if="canAny([PERM.PROD_FAMILIES_NAV, PERM.PROD_MASTER_EDIT])" class="master-group">Productos</h3>
            <div v-if="canAny([PERM.PROD_FAMILIES_NAV, PERM.PROD_MASTER_EDIT])" class="master-grid">
              <button v-if="can(PERM.PROD_MASTER_EDIT)" type="button" class="master-card master-card--family" @click="router.push({name:'ClasesProducto'})">
                <span class="master-icon"><i class="pi pi-sitemap"></i></span>
                <span class="master-copy"><strong>Clases de producto</strong><small>Jerarquía de clases y sus características técnicas. Hacen falta para fabricar un artículo.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>

              <button v-if="can(PERM.PROD_FAMILIES_NAV)" type="button" class="master-card master-card--family" @click="openFamiliasProductos">
                <span class="master-icon"><i class="pi pi-bookmark"></i></span>
                <span class="master-copy"><strong>Familias de productos</strong><small>Clasificación común para organizar el catálogo de productos y servicios.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>

              <button v-if="can(PERM.PROD_FAMILIES_NAV)" type="button" class="master-card master-card--family" @click="router.push({name:'Etiquetas'})">
                <span class="master-icon"><i class="pi pi-tags"></i></span>
                <span class="master-copy"><strong>Etiquetas Zebra (ZPL)</strong><small>Diseñador de etiquetas de producto, precio, lote y ubicación.</small></span>
                <span class="master-action">Gestionar <i class="pi pi-arrow-right"></i></span>
              </button>
            </div>

            <div class="master-note"><i class="pi pi-info-circle"></i><span>Los cambios realizados en estos catálogos se aplican a los documentos y módulos que los utilizan.</span></div>
          </section>

        </TabPanel>

        <TabPanel v-if="can(PERM.SYS_TECH)" value="4"><AiSettingsPanel v-if="activeTab === '4'"/></TabPanel>

        <TabPanel v-if="can(PERM.SYS_TECH)" value="5"><BackupPanel v-if="activeTab === '5'"/></TabPanel>
      </TabPanels>
    </Tabs>

    <!-- Única botonera común de Empresa y Preferencias.
         Está fuera de Tabs para ocupar todo el ancho del panel. -->
    <div v-if="activeTab === '0' || activeTab === '1'" class="settings-global-actions">
      <Button
        v-if="can(PERM.SYS_COMPANY)" label="Guardar Cambios"
        icon="pi pi-save"
        :loading="loading"
        @click="saveData"
        size="small"
      />
    </div>
  </main>

  <Frm_FamiliasProductos ref="familiasProductosRef" />
</template>


<style scoped>
.settings-page {
  --kiwi: #9cc10a;
  --kiwi-dark: #648506;
  --settings-border: #e2e7ec;
  --settings-soft: #f7f9fa;
  --settings-text: #263144;
  --settings-muted: #7b8595;
  width: 100%;
  min-height: calc(100dvh - 66px);
  display: flex;
  flex-direction: column;
  padding: 18px 16px 72px;
  box-sizing: border-box;
  color: #243044;
  background: rgba(248, 250, 251, .62);
}

.settings-header {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 22px;
  padding: 16px 22px;
  border: 1px solid #e4e9d2;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 7px 20px rgba(31, 41, 55, .06);
}

.settings-header::after {
  content: "";
  position: absolute;
  z-index: 0;
  width: 300px;
  height: 300px;
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  background: url('/logos/logo512.png') center/contain no-repeat;
  filter: grayscale(1);
  opacity: .075;
  pointer-events: none;
}
.settings-header > * { position: relative; z-index: 1; }

.settings-title { display: flex; align-items: center; gap: 15px; }
.settings-icon {
  display: grid;
  width: 52px;
  height: 52px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 14px;
  color: #fff;
  background: linear-gradient(135deg, #b1d70e, #719808);
  box-shadow: 0 7px 16px rgba(113, 152, 8, .22);
}
.settings-icon i { font-size: 1.35rem; }
.breadcrumb { color: #8a93a2; font-size: .8rem; font-weight: 700; }
.settings-title h1 { margin: 3px 0 2px; color: #202939; font-size: 1.4rem; }
.settings-title p { margin: 0; color: #7a8494; font-size: .92rem; }

.settings-page :deep(.p-tabs) {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}
.settings-page :deep(.p-tablist) {
  overflow: hidden;
  border: 1px solid #e1e6ec;
  border-radius: 13px 13px 0 0;
  background: #fff;
  box-shadow: 0 4px 14px rgba(30, 41, 59, .045);
}
.settings-page :deep(.p-tablist-tab-list) {
  gap: 4px;
  padding: 6px;
  border: 0;
  background: transparent;
}
.settings-page :deep(.p-tab) {
  display: flex;
  min-width: 155px;
  justify-content: center;
  gap: 8px;
  padding: 11px 18px;
  border: 0;
  border-radius: 9px;
  color: #707b8d;
  font-size: .92rem;
  font-weight: 700;
}
.settings-page :deep(.p-tab:hover) { color: var(--kiwi-dark); background: #f7faed; }
.settings-page :deep(.p-tab-active) { color: #4e6905; background: #edf5d9; box-shadow: inset 0 0 0 1px #dce8b8; }
.settings-page :deep(.p-tabpanels) {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  display: flex;
  padding: 22px;
  border: 1px solid #e1e6ec;
  border-top: 0;
  border-radius: 0 0 13px 13px;
  background: #f6f8fa;
}

.settings-page :deep(.surface-50) { background: transparent !important; }
.settings-page :deep(.surface-border) { border-color: #e1e6ec !important; }
.settings-page :deep(.shadow-sm) { box-shadow: 0 3px 12px rgba(30, 41, 59, .045) !important; }
.settings-page :deep(.bg-white) { border-radius: 12px !important; }
.settings-page :deep(h5.text-primary) {
  padding-bottom: 11px;
  border-bottom: 1px solid #edf0f3;
  color: #445064 !important;
  font-size: 1rem;
  letter-spacing: .01em;
}
.settings-page :deep(h5.text-primary i) { color: var(--kiwi-dark); }
.settings-page :deep(.p-inputtext),
.settings-page :deep(.p-inputnumber),
.settings-page :deep(.p-select),
.settings-page :deep(.p-password) { border-radius: 8px; }
.settings-page :deep(.p-floatlabel-in .province-select .p-select-label) {
  padding-block-start: var(--p-floatlabel-in-input-padding-top);
  padding-block-end: var(--p-floatlabel-in-input-padding-bottom);
}
.settings-page :deep(.p-inputtext:focus),
.settings-page :deep(.p-select.p-focus) { border-color: var(--kiwi); box-shadow: 0 0 0 2px rgba(156, 193, 10, .13); }
/* Jerarquía común: acción principal verde, secundarias neutras y peligros intactos. */
.settings-page :deep(.p-button) {
  min-height: 36px;
  border-radius: 8px;
}
.settings-page :deep(.p-button:not(.p-button-text):not(.p-button-outlined):not(.p-button-secondary):not(.p-button-danger):not(.p-button-warn):not(:disabled)) {
  border-color: #9cc10a;
  background: #9cc10a;
  color: #253000 !important;
}
.settings-page :deep(.p-button:not(.p-button-text):not(.p-button-outlined):not(.p-button-secondary):not(.p-button-danger):not(.p-button-warn):not(:disabled):hover) {
  border-color: #8bad09;
  background: #8bad09;
}
.settings-page :deep(.p-button-outlined:not(.p-button-danger):not(.p-button-warn)) {
  background: #fff;
  border-color: #cbd5e1;
  color: #445064 !important;
}
.settings-page :deep(.p-button-outlined:not(.p-button-danger):not(.p-button-warn):not(:disabled):hover) {
  background: #f1f5f9;
  border-color: #94a3b8;
}
.settings-page :deep(.p-tabpanel) {
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  margin: 0;
}
.settings-page :deep(.p-tabpanel[data-p-active="true"]) {
  display: flex;
  flex-direction: column;
}
.settings-page :deep(.p-tabpanel > *) {
  width: 100%;
}
.settings-page :deep(.backup-panel),
.settings-page :deep(.ai-settings) {
  max-width: none;
}
.settings-page :deep(.backup-card),
.settings-page :deep(.bg-white) {
  border: 1px solid #e1e6ec;
  border-radius: 12px;
  background: #fff;
  box-shadow: none !important;
}
.settings-page :deep(.kiwik-separator) {
  margin-block: 20px 16px;
}

.master-data { min-height: 410px; }
.master-data-header { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 22px; padding: 22px 24px 22px 28px; border: 1px solid var(--settings-border); border-radius: 14px; background: #fff; }
.master-data-header::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 4px; background: var(--kiwi); }
.master-eyebrow { color: var(--kiwi-dark); font-size: .76rem; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.master-data-header h2 { margin: 5px 0 4px; color: #263144; font-size: 1.3rem; }
.master-data-header p { margin: 0; color: #7b8595; font-size: .92rem; }
.master-summary { display: grid; grid-template-columns: auto auto; align-items: center; column-gap: 8px; min-width: 118px; padding: 11px 15px; border-radius: 11px; color: var(--kiwi-dark); background: #f0f7d5; }
.master-summary i { grid-row: 1 / 3; font-size: 1.25rem; }
.master-summary strong { font-size: 1.05rem; line-height: 1; }
.master-summary span { color: #77805d; font-size: .73rem; }
.master-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 16px; }
.master-group { margin: 22px 0 12px; color: #263144; font-size: 1.02rem; }
.master-card { --card-color: #648506; display: flex; min-height: 205px; flex-direction: column; align-items: flex-start; padding: 20px; border: 1px solid #e0e5eb; border-radius: 14px; color: #263144; background: #fff; text-align: left; cursor: pointer; box-shadow: 0 4px 14px rgba(30,41,59,.055); transition: transform 180ms ease,border-color 180ms ease,box-shadow 180ms ease; }
.master-card:hover { transform: translateY(-4px); border-color: var(--card-color); box-shadow: 0 14px 27px rgba(30,41,59,.11); }
.master-card:focus-visible { outline: 2px solid var(--card-color); outline-offset: 2px; }
.master-card--tax { --card-color: #dc7c22; }
.master-card--certificate { --card-color: #2875b6; }
.master-card--family { --card-color: #719808; }
.master-icon { display: grid; width: 48px; height: 48px; place-items: center; border-radius: 12px; color: #fff; background: var(--card-color); box-shadow: 0 6px 13px color-mix(in srgb,var(--card-color) 28%,transparent); }
.master-icon i { font-size: 1.25rem; }
.master-copy { display: flex; flex: 1; flex-direction: column; gap: 7px; margin-top: 17px; }
.master-copy strong { font-size: 1.05rem; }
.master-copy small { color: #778192; font-size: .88rem; line-height: 1.48; }
.master-action { display: flex; width: 100%; align-items: center; justify-content: space-between; margin-top: 17px; padding-top: 13px; border-top: 1px solid #edf0f3; color: var(--card-color); font-size: .84rem; font-weight: 800; }
.master-action i { font-size: .7rem; transition: transform 150ms ease; }
.master-card:hover .master-action i { transform: translateX(3px); }
.master-note { display: flex; align-items: center; gap: 9px; margin-top: 18px; padding: 12px 15px; border: 1px dashed #d8dee6; border-radius: 10px; color: #7d8797; background: #fafbfc; font-size: .84rem; }
.master-note i { color: var(--kiwi-dark); }
.document-root-warning { display:flex; align-items:flex-start; gap:9px; margin-top:12px; padding:12px 14px; border:1px solid #efd99d; border-radius:9px; color:#735b18; background:#fff9e8; font-size:.84rem; line-height:1.45; }
.document-root-warning i { margin-top:2px; color:#a97800; }
.document-root-warning.document-root-managed { border-color:#cfe3d8; color:#416456; background:#f2faf6; }
.document-root-warning.document-root-managed i { color:#5e987d; }

@media (max-width: 760px) {
  .settings-page { padding: 16px 14px 84px; }
  .settings-header { align-items: flex-start; }
  .settings-title p { display: none; }
  .settings-page :deep(.p-tab) { min-width: auto; flex: 1; padding: 13px 9px; }
  .settings-page :deep(.p-tab span) { display: none; }
  .settings-page :deep(.p-tabpanels) { padding: 12px; }
  .master-data-header { align-items: flex-start; }
  .master-summary { display: none; }
  .master-grid { grid-template-columns: 1fr; }
  .master-card { min-height: 190px; }
}

@media (min-width: 761px) and (max-width: 1180px) {
  .master-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}


/* =========================================================
   AJUSTES V3
   Un único panel blanco principal para el contenido.
   ========================================================= */

/* TabPanels es ahora el gran Card/panel blanco principal. */
.settings-page :deep(.p-tabpanels) {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  display: flex;
  margin-top: 18px;
  padding: 26px;
  border: 1px solid #e1e6ec;
  border-radius: 14px;
  background: #ffffff;
  box-shadow: 0 6px 20px rgba(30, 41, 59, .055);
}

/* Navegación independiente del panel principal. */
.settings-page :deep(.p-tablist) {
  border-radius: 13px;
}

.settings-page :deep(.p-tabpanel) {
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  margin: 0;
  background: transparent;
}

.settings-page :deep(.p-tabpanel[data-p-active="true"]) {
  display: flex;
  flex-direction: column;
}

/* Empresa: fuera el gran bloque gris interior. */
.settings-page :deep(.p-tabpanel .surface-50) {
  padding: 0 !important;
  border: 0 !important;
  background: transparent !important;
}

/* Datos básicos, Dirección y SMTP pasan a ser secciones,
   no Cards grandes anidados. */
.settings-page :deep(.p-tabpanel .bg-white) {
  padding: 18px 0 22px !important;
  margin-bottom: 8px !important;
  border: 0 !important;
  border-bottom: 1px solid #e8ecf0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}

.company-brand-card {
  position: sticky;
  top: 16px;
  height: 218px;
  border-color: var(--settings-border) !important;
  background: linear-gradient(145deg, #fafcf4, #f5f8fa) !important;
}

.company-logo {
  width: min(100%, 210px);
  max-height: 124px;
  object-fit: contain;
}

.settings-form-section {
  position: relative;
}

.settings-form-section > h5 i {
  width: 31px;
  height: 31px;
  display: inline-grid;
  place-items: center;
  border-radius: 8px;
  background: #f0f7d5;
}

.setting-toggle {
  min-width: 180px;
  border-color: var(--settings-border) !important;
  background: var(--settings-soft);
}

.preferences-layout {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.settings-form-section--preference {
  min-width: 0;
  padding: 20px;
  border: 1px solid var(--settings-border);
  border-radius: 13px;
  background: #fff;
}

.settings-form-section--preference:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

.users-tab {
  min-height: 0;
  height: 100%;
}

.settings-page :deep(.p-tabpanel .bg-white:last-child) {
  border-bottom: 0 !important;
  margin-bottom: 0 !important;
}

.settings-page :deep(.p-tabpanel .settings-section-last) {
  border-bottom: 0 !important;
  margin-bottom: 0 !important;
}



/* Zona de logo integrada, con fondo suave. */
.settings-page :deep(.p-tabpanel .col-12.md\:col-3 > .border-round.border-1) {
  border-color: #e5e9ee !important;
  background: #f8fafb;
}

/* Paneles hijos al 100%, sin un segundo gran fondo blanco. */
.settings-page :deep(.settings-panel),
.settings-page :deep(.backup-panel),
.settings-page :deep(.ai-settings),
.settings-page :deep(.document-backups) {
  width: 100%;
  max-width: none;
  min-width: 0;
  min-height: 0;
  background: transparent;
}

.settings-page :deep(.settings-panel > .p-card),
.settings-page :deep(.backup-panel > .p-card),
.settings-page :deep(.ai-settings > .p-card),
.settings-page :deep(.document-backups > .p-card) {
  border: 0;
  background: transparent;
  box-shadow: none;
}

.settings-page :deep(h5.text-primary) {
  margin-bottom: 18px !important;
  padding-bottom: 10px;
  border-bottom: 1px solid #edf0f3;
}

@media (max-width: 760px) {
  .settings-page :deep(.p-tabpanels) {
    margin-top: 12px;
    padding: 16px;
    border-radius: 12px;
  }

  .company-brand-card {
    position: static;
    height: 190px;
  }

  .preferences-layout {
    grid-template-columns: 1fr;
  }

  .settings-form-section--preference:last-child:nth-child(odd) {
    grid-column: auto;
  }
}


/* =========================================================
   SALVAGUARDA
   Esta pestaña usa altura natural: no se estira hasta ocupar
   todo el alto disponible cuando su contenido es más corto.
   ========================================================= */
.settings-page--natural-height {
  min-height: 0;
}

.settings-page--natural-height :deep(.p-tabs),
.settings-page--natural-height :deep(.p-tabpanels),
.settings-page--natural-height :deep(.p-tabpanel[data-p-active="true"]) {
  flex: 0 0 auto !important;
  min-height: 0 !important;
}

.settings-page--natural-height :deep(.p-tabpanels) {
  display: block !important;
}

.settings-page--natural-height :deep(.p-tabpanel[data-p-active="true"]) {
  display: block !important;
}

.settings-page--natural-height :deep(.backup-panel),
.settings-page--natural-height :deep(.settings-panel),
.settings-page--natural-height :deep(.settings-panel__content) {
  height: auto !important;
  min-height: 0 !important;
  flex: 0 0 auto !important;
}


/* Separación visual entre los paneles internos de Salvaguarda. */
.settings-page--natural-height :deep(.backup-panel .backup-section),
.settings-page--natural-height :deep(.backup-panel .document-backups),
.settings-page--natural-height :deep(.backup-panel .settings-panel) {
  margin-bottom: 20px;
}

.settings-page--natural-height :deep(.backup-panel > * + *) {
  margin-top: 20px;
}


/* Única zona de guardado común a Empresa y Preferencias.
   Fuera de Tabs: la línea ocupa de extremo a extremo. */
.settings-global-actions {
  width: 100%;
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
  padding: 16px 0 0;
  border-top: 2px solid var(--kiwi);
  box-sizing: border-box;
}

</style>

<script setup lang="ts">
import AiSettingsPanel from './AiSettingsPanel.vue';
import BackupPanel from './BackupPanel.vue';
import ApplicationModulesPanel from './ApplicationModulesPanel.vue';
import { useAuthStore } from '@/stores/authStore';
const aiAuth=useAuthStore();
import { useSecurityStore } from '@/stores/securityStore';
import { PERM } from '@/services/Frm_Main/permissions';
const securityStore = useSecurityStore();
const isAdmin = computed(() => aiAuth.user?.admin === true || securityStore.admin);
const can = (perm: string) => aiAuth.user?.admin === true || securityStore.hasPermission(perm);
const canAny = (perms: string[]) => aiAuth.user?.admin === true || perms.some((p) => securityStore.hasPermission(p));
const masterCount = computed(() => [PERM.SYS_BANK, PERM.SYS_TAX, PERM.CERT_ACCESS, PERM.PROD_MASTER_EDIT, PERM.PROD_FAMILIES_NAV, PERM.PROD_FAMILIES_NAV].filter((perm) => can(perm)).length + (aiAuth.user?.admin ? 2 : 0));
const firstAllowedTab = (): string => {
  if (can(PERM.SYS_COMPANY)) return '0';
  if (aiAuth.user?.admin) return '6';
  if (can(PERM.SYS_USERS)) return '2';
  if (canAny([PERM.SYS_BANK, PERM.SYS_TAX, PERM.CERT_ACCESS, PERM.PROD_FAMILIES_NAV, PERM.PROD_MASTER_EDIT])) return '3';
  if (can(PERM.SYS_TECH)) return '4';
  return '0';
};
const isTabAllowed = (tab: string): boolean => {
  if (tab === '0' || tab === '1') return can(PERM.SYS_COMPANY);
  if (tab === '6') return aiAuth.user?.admin === true;
  if (tab === '2') return can(PERM.SYS_USERS);
  if (tab === '3') return canAny([PERM.SYS_BANK, PERM.SYS_TAX, PERM.CERT_ACCESS, PERM.PROD_FAMILIES_NAV, PERM.PROD_MASTER_EDIT]);
  return can(PERM.SYS_TECH);
};
import { computed, onMounted, ref, watch } from 'vue';
import Password from 'primevue/password';
import { useRouter } from 'vue-router';
import FileUpload from 'primevue/fileupload'
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import Select from 'primevue/select';
import FloatLabel from 'primevue/floatlabel';
import Checkbox from 'primevue/checkbox';
import Tabs from 'primevue/tabs';
import TabList from 'primevue/tablist';
import Tab from 'primevue/tab';
import TabPanels from 'primevue/tabpanels';
import TabPanel from 'primevue/tabpanel';
import Textarea from 'primevue/textarea';
import UsuariosTabla from "../../../components/Frm_Ajustes/ListGridUsers.vue";
import { useRoute } from 'vue-router';
import { Frm_Ajustes } from '../../../services/Frm_Ajustes/Frm_Ajustes';
import 'primeicons/primeicons.css';
import Frm_FamiliasProductos from '../../Frm_Products/Frm_FamiliasProductos/Frm_FamiliaProductos.vue';
import { getInstallationState } from '../../../services/Installation/installationService';


const activeTab = ref<string>('0');
const route = useRoute();
const router = useRouter();
const { formData, loading, testingSmtp, testSmtpConnection, saveData, provincias, loadData, onUploadLogo, baseUrl, handleImageError, handleImageLoad, openUserDialog } = Frm_Ajustes();
const familiasProductosRef = ref<InstanceType<typeof Frm_FamiliasProductos> | null>(null);
const documentRootManaged = ref(false);
const deploymentLabel = ref('KiwiKERP Cloud');

onMounted(async () => {
  loadData();
  const installation = await getInstallationState();
  documentRootManaged.value = installation.documentRootManaged === true;
  if (installation.deploymentMode === 'STANDARD_CLOUD') deploymentLabel.value = 'KiwiKERP Standard Cloud';
  if (installation.deploymentMode === 'CUSTOM_CLOUD') deploymentLabel.value = 'KiwiKERP Custom Cloud';
});


const updateActiveTab = function (queryTab: any): void {
  if (queryTab) {
const requested=String(queryTab);
    activeTab.value=isTabAllowed(requested)?requested:firstAllowedTab();
  } else if (!isTabAllowed(activeTab.value)) {
    activeTab.value = firstAllowedTab();
  }
};

function volverAlDashboard() {
  router.push({ name: 'Dashboard' });
}

watch(
  function () { return route.query.tab; },
  function (newTab) {
    updateActiveTab(newTab);
  },
  { immediate: true }
);
watch(() => [aiAuth.user?.admin, securityStore.attributes], () => { if(!isTabAllowed(activeTab.value))activeTab.value=firstAllowedTab(); });


function openSalesTax() {

  router.push({
    name: 'Taxas'
  });

}


const openCertificates = () => {
  router.push('/security/Frm_Certificates');
};






const openFamiliasProductos = () => {
    router.push({
        name: 'FamiliasProductos'       
    });
};

</script>
