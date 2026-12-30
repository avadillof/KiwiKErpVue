/**
 * Catálogo único de permisos (security_attributes.SECURITY_ATTRIBUTES_DS_CODE).
 * Fuente de verdad en el front. El back lo espeja en
 * `security/SecurityPermissions.java` y la BBDD en
 * `db/migration/V2026092502__security_attributes.sql` + `BBDD.sql`.
 *
 * Reglas:
 * - No usar strings sueltos: `hasPermission(PERM.X)` en vez de `hasPermission('...')`.
 * - Los códigos LEGACY se mantienen por compat (filas ya en BBDD de clientes)
 *   pero el código nuevo debe usar el bueno.
 */
export const PERM = {
  // ---------- ENTITIES · cat 16 General Entidades ----------
  ENTI_GEN_EDIT: 'ENTI_GEN_0001', // crear + editar (borrar va en ENTI_GEN_DELETE)
  ENTI_GEN_DOCS: 'ENTI_GEN_0002',
  ENTI_GEN_NOTES: 'ENTI_GEN_0003',
  ENTI_GEN_DELETE: 'ENTI_GEN_0004', // NUEVO (antes se reusaba 0001 para borrar)
  ENTI_GEN_CONTACTS: 'ENTI_GEN_0005', // ver pestaña Contactos en ficha entidad
  ENTI_GEN_IMPORT: 'ENTI_GEN_0006', // importar clientes y proveedores desde Excel

  // ---------- ENTITIES · cat 15 Contactos ----------
  ENTI_CON_EDIT: 'ENTI_CON_0001',
  ENTI_CON_ADDRESS: 'ENTI_CON_0002',
  ENTI_CON_NOTES: 'ENTI_CON_0003', // bueno (4 dígitos)
  ENTI_CON_DOCS: 'ENTI_CON_0004', // bueno (4 dígitos)
  ENTI_CON_DELETE: 'ENTI_CON_0005', // NUEVO (antes se reusaba 0001 para borrar)

  // ---------- PRODUCTS · cat 17 General Productos ----------
  PROD_EDIT: 'PROSER_GEN_0001', // crear + editar
  PROD_DOCS: 'PROSER_GEN_0002',
  PROD_NOTES: 'PROSER_GEN_0003',
  PROD_PHOTO: 'PROSER_GEN_0004',
  PROD_FAMILIES_NAV: 'PROSER_GEN_0005', // ver módulo Familias
  PROD_PRICE_UPDATE: 'PROSER_GEN_0077',
  PROD_TAX: 'PROSER_GEN_0078', // acceder a Impuestos
  PROD_MASTER_EDIT: 'PROSER_GEN_0080', // cambios ficha general
  PROD_IMPORT: 'PROSER_GEN_0085', // importar productos y servicios desde Excel
  DRAWINGS_VIEW: 'PROSER_GEN_0086', // consultar planos
  DRAWINGS_EDIT: 'PROSER_GEN_0087', // subir y modificar planos y sus categorías
  DRAWINGS_PUBLISH: 'PROSER_GEN_0088', // publicar planos
  CERTIFICATES_VIEW: 'PROSER_GEN_0089', // consultar certificados y sus requisitos
  CERTIFICATES_SETUP: 'PROSER_GEN_0090', // configurar tipos de certificado y requisitos
  CERTIFICATES_REGISTER: 'PROSER_GEN_0091', // pedir y registrar certificados recibidos
  CERTIFICATES_VALIDATE: 'PROSER_GEN_0092', // validar, rechazar y revocar certificados
  QUALITY_RESOLVE: 'PROSER_GEN_0093', // validar controles y resolver no conformidades
  QUALITY_CONCESSION: 'PROSER_GEN_0094', // autorizar concesiones
  OWN_CERTIFICATES_TEMPLATES: 'PROSER_GEN_0095', // configurar plantillas de certificados propios
  OWN_CERTIFICATES_PREPARE: 'PROSER_GEN_0096', // preparar certificados propios
  OWN_CERTIFICATES_VALIDATE: 'PROSER_GEN_0097', // validar certificados propios
  OWN_CERTIFICATES_SIGN: 'PROSER_GEN_0098', // registrar sus firmas
  OWN_CERTIFICATES_ISSUE: 'PROSER_GEN_0099', // emitirlos
  OWN_CERTIFICATES_REVOKE: 'PROSER_GEN_0100', // revocarlos
  OWN_CERTIFICATES_DELIVER: 'PROSER_GEN_0101', // registrar su entrega al cliente
  QUALITY_PORTAL_ACCESS: 'PROSER_GEN_0102', // autorizar a personas de fuera en el apartado de Calidad del Portal
  PROD_DOC_DELETE: 'PROSER_GEN_0014',
  PROD_DOC_UPLOAD: 'PROSER_GEN_0015',
  PROD_DELETE: 'PROSER_GEN_0016', // NUEVO (antes se reusaba 0001 para borrar)

  // ---------- PRODUCTS · cat 18 Familias ----------
  FAM_EDIT: 'PROSER_GEN_0006', // crear + editar + borrar
  FAM_NOTES: 'PROSER_GEN_0007',
  FAM_DOCS: 'PROSER_GEN_0008',
  FAM_FIELDS: 'PROSER_GEN_0009', // gestionar campos/atributos

  // ---------- SALES · cat 1000 General Ventas ----------
  SALES_OPTIONS: 'SALES_GEN_0001', // acceso general ventas
  SALES_NAV_QUOTES: 'SALES_GEN_0002',
  SALES_AI: 'SALES_GEN_0018',
  SALES_NAV_DELIVERY: 'SALES_GEN_0003',
  SALES_NAV_ORDERS: 'SALES_GEN_0004',
  SALES_NAV_INVOICES: 'SALES_GEN_0005',
  SALES_NAV_CREDIT: 'SALES_GEN_0006',
  SALES_NAV_PRICELIST: 'SALES_GEN_0013', // NUEVO (Lista de Precios no tenía)
  SALES_SETTINGS: 'SALES_GEN_0014', // NUEVO (AjustesVentas no tenía)

  // ---------- SALES · cat 1001 Presupuestos ----------
  QUOTE_EDIT: 'SALES_GEN_0007',
  QUOTE_NOTES: 'SALES_GEN_0008',
  QUOTE_DOCS: 'SALES_GEN_0009',
  QUOTE_REOPEN_CANCELLED: 'SALES_GEN_0010', // convertir un cancelado
  QUOTE_EMAIL: 'SALES_GEN_0011',
  QUOTE_PRINT: 'SALES_GEN_0012',
  QUOTE_DELETE: 'SALES_GEN_0015', // NUEVO (borrar/anular)
  QUOTE_ACCEPT: 'SALES_GEN_0016', // NUEVO (aceptar = convertir a pedido)
  QUOTE_REOPEN: 'SALES_GEN_0017', // NUEVO (reabrir)

  // ---------- SALES · cat 1002 Pedidos ----------
  ORDER_EDIT: 'SALES_GEN_PV0007',
  ORDER_NOTES: 'SALES_GEN_PV0008',
  ORDER_DOCS: 'SALES_GEN_PV0009',
  ORDER_EMAIL: 'SALES_GEN_PV0010',
  ORDER_PRINT: 'SALES_GEN_PV0011',
  ORDER_STATE: 'SALES_GEN_PV0012', // NUEVO (confirmar/bloquear/cancelar)
  ORDER_TO_DELIVERY: 'SALES_GEN_PV0013', // NUEVO (generar albarán)
  ORDER_TO_INVOICE: 'SALES_GEN_PV0014', // NUEVO (facturar desde pedido)
  ORDER_DELETE: 'SALES_GEN_PV0015', // NUEVO

  // ---------- SALES · cat 1003 Albaranes ----------
  DELIV_EDIT: 'SALES_GEN_AL0007',
  DELIV_NOTES: 'SALES_GEN_AL0008',
  DELIV_DOCS: 'SALES_GEN_AL0009', // NUEVO (faltaba; justificantes)
  DELIV_EMAIL: 'SALES_GEN_AL0010',
  DELIV_PRINT: 'SALES_GEN_AL0011',
  DELIV_RECTIFY_LINE: 'SALES_GEN_AL0012',
  DELIV_STATE: 'SALES_GEN_AL0013', // NUEVO (confirmar/anular)
  DELIV_TO_INVOICE: 'SALES_GEN_AL0014', // NUEVO (facturar)
  DELIV_PICKUP: 'SALES_GEN_AL0015', // NUEVO (registrar recogida)

  // ---------- SALES · cat 1004 Facturas ----------
  INV_EDIT: 'SALES_GEN_FC0007',
  INV_NOTES: 'SALES_GEN_FC0008',
  INV_DOCS: 'SALES_GEN_FC0009', // NUEVO (faltaba)
  INV_EMAIL: 'SALES_GEN_FC0010',
  INV_PRINT: 'SALES_GEN_FC0011',
  INV_PRIOR_YEAR: 'SALES_GEN_FC0012', // asignar años anteriores
  INV_ISSUE: 'SALES_GEN_FC0013', // NUEVO (emitir/guardar/emitir/anular)
  INV_MARK_PAID: 'SALES_GEN_FC0014', // NUEVO (marcar pagada)
  INV_DUES: 'SALES_GEN_FC0015', // NUEVO (vencimientos/cobros)
  INV_VERIFACTU: 'SALES_GEN_FC0016', // NUEVO (reintentar/subsanar)

  // ---------- SALES · cat 1005 Rectificativas ----------
  CREDIT_EDIT: 'SALES_GEN_RFC0007',
  CREDIT_NOTES: 'SALES_GEN_RFC0008',
  CREDIT_DOCS: 'SALES_GEN_RFC0009', // NUEVO (faltaba)
  CREDIT_EMAIL: 'SALES_GEN_RFC0010',
  CREDIT_PRINT: 'SALES_GEN_RFC0011',
  CREDIT_ISSUE: 'SALES_GEN_RFC0012', // NUEVO (emitir/anular)
  CREDIT_MARK_PAID: 'SALES_GEN_RFC0013', // NUEVO

  // ---------- SALES · cat 1006 Lista de Precios (NUEVA categoría) ----------
  PRICELIST_VIEW: 'SALES_LP_0001',
  PRICELIST_EDIT: 'SALES_LP_0002',
  PRICELIST_SIMULATE: 'SALES_LP_0003',

  // ---------- PURCHASES · cat 2000 General Compras ----------
  // Espejo de SALES (BBDD: V2026100303__purchases_security.sql).
  // Sin VeriFactu ni lista de precios: en compras no aplican.
  PURCHASE_OPTIONS: 'PURCHASE_GEN_0001', // acceso general compras
  PURCHASE_NAV_DELIVERY: 'PURCHASE_GEN_0002',
  PURCHASE_NAV_ORDERS: 'PURCHASE_GEN_0003',
  PURCHASE_NAV_INVOICES: 'PURCHASE_GEN_0004',
  PURCHASE_NAV_CREDIT: 'PURCHASE_GEN_0005',
  PURCHASE_DIARY: 'PURCHASE_GEN_0006', // diario de compras (informes)
  PURCHASE_SETTINGS: 'PURCHASE_GEN_0007', // ajustes de compras (series)
  PURCHASE_AI: 'PURCHASE_GEN_0008', // leer PDF y buscar alternativas con IA
  PURCHASE_AI_APPLY: 'PURCHASE_GEN_0009',

  // ---------- PURCHASES · cat 2001 Pedidos de compra (fase 2) ----------
  PURCHASE_ORDER_EDIT: 'PURCHASE_GEN_PO0007',
  PURCHASE_ORDER_NOTES: 'PURCHASE_GEN_PO0008',
  PURCHASE_ORDER_DOCS: 'PURCHASE_GEN_PO0009',
  PURCHASE_ORDER_STATE: 'PURCHASE_GEN_PO0012', // confirmar/anular
  PURCHASE_ORDER_DELETE: 'PURCHASE_GEN_PO0015',

  // ---------- PURCHASES · cat 2002 Albaranes de compra ----------
  PURCHASE_DELIV_EDIT: 'PURCHASE_GEN_AL0007',
  PURCHASE_DELIV_NOTES: 'PURCHASE_GEN_AL0008',
  PURCHASE_DELIV_DOCS: 'PURCHASE_GEN_AL0009',
  PURCHASE_DELIV_STATE: 'PURCHASE_GEN_AL0013', // confirmar/anular
  PURCHASE_DELIV_TO_INVOICE: 'PURCHASE_GEN_AL0014', // facturar albarán

  // ---------- PURCHASES · cat 2003 Facturas de compra ----------
  PURCHASE_INV_EDIT: 'PURCHASE_GEN_FC0007',
  PURCHASE_INV_NOTES: 'PURCHASE_GEN_FC0008',
  PURCHASE_INV_DOCS: 'PURCHASE_GEN_FC0009',
  PURCHASE_INV_ISSUE: 'PURCHASE_GEN_FC0013', // registrar/anular
  PURCHASE_INV_MARK_PAID: 'PURCHASE_GEN_FC0014',
  PURCHASE_INV_DUES: 'PURCHASE_GEN_FC0015', // vencimientos y pagos

  // ---------- PURCHASES · cat 2004 Rectificativas de compra (fase 2) ----------
  PURCHASE_CREDIT_EDIT: 'PURCHASE_GEN_RFC0007',
  PURCHASE_CREDIT_NOTES: 'PURCHASE_GEN_RFC0008',
  PURCHASE_CREDIT_DOCS: 'PURCHASE_GEN_RFC0009',
  PURCHASE_CREDIT_ISSUE: 'PURCHASE_GEN_RFC0012',
  PURCHASE_CREDIT_MARK_PAID: 'PURCHASE_GEN_RFC0013',

  // ---------- TASKS · cat 3000 ----------
  TASK_ACCESS: 'TASK_GEN_0001',
  TASK_EDIT: 'TASK_GEN_0002',
  TASK_BILLING_PENDING: 'TASK_GEN_0003',
  TASK_BILL: 'TASK_GEN_0004',
  TASK_DELETE: 'TASK_GEN_0005', // NUEVO (borrar/archivar)
  TASK_VIEW_ALL: 'TASK_GEN_0006', // solo mirar las de otros
  TASK_EDIT_OTHERS: 'TASK_GEN_0007',
  TASK_REASSIGN_OTHERS: 'TASK_GEN_0008',
  TASK_HOURS_OTHERS: 'TASK_GEN_0009',

  // ---------- MANUFACTURING · cat 6000 ----------
  MANUFACTURING_ACCESS: 'MANUFACTURING_GEN_0001',
  MANUFACTURING_PRODUCTS: 'MANUFACTURING_GEN_0002',
  MANUFACTURING_BOM: 'MANUFACTURING_GEN_0003',
  MANUFACTURING_PHASES: 'MANUFACTURING_GEN_0004',
  MANUFACTURING_WORK_CENTERS: 'MANUFACTURING_GEN_0005',
  MANUFACTURING_MACHINES: 'MANUFACTURING_GEN_0006',
  MANUFACTURING_ORDERS: 'MANUFACTURING_GEN_0007',
  MANUFACTURING_EXECUTION: 'MANUFACTURING_GEN_0008',
  TECHNICAL_SHEETS_VIEW: 'MANUFACTURING_GEN_0009',
  TECHNICAL_SHEETS_EDIT: 'MANUFACTURING_GEN_0010',
  TECHNICAL_SHEETS_PUBLISH: 'MANUFACTURING_GEN_0011',
  MANUFACTURING_PUBLISH: 'MANUFACTURING_GEN_0012', // publicar o retirar rutas y listas de materiales
  MANUFACTURING_AI: 'MANUFACTURING_GEN_0013',
  MANUFACTURING_BULK_CANCEL: 'MANUFACTURING_GEN_0014', // anular varias OF a la vez; hace falta además MANUFACTURING_ORDERS

  // ---------- WAREHOUSE · cat 7000 ----------
  WAREHOUSE_ACCESS: 'WAREHOUSE_GEN_0001',
  WAREHOUSE_MASTER: 'WAREHOUSE_GEN_0002',
  WAREHOUSE_VIEW: 'WAREHOUSE_GEN_0003',
  WAREHOUSE_MOVEMENTS: 'WAREHOUSE_GEN_0004',
  WAREHOUSE_RESERVATIONS: 'WAREHOUSE_GEN_0005',
  WAREHOUSE_RECONCILE: 'WAREHOUSE_GEN_0006',
  // Dentro de WAREHOUSE_MOVEMENTS, que hace falta siempre
  WAREHOUSE_ENTRIES: 'WAREHOUSE_GEN_0007',
  WAREHOUSE_ISSUES: 'WAREHOUSE_GEN_0008',
  WAREHOUSE_TRANSFERS: 'WAREHOUSE_GEN_0009',
  WAREHOUSE_INVENTORY: 'WAREHOUSE_GEN_0010',

  // ---------- HUMAN RESOURCES · cat 8000 ----------
  HR_ACCESS: 'HR_GEN_0001',
  HR_VIEW: 'HR_GEN_0002',
  HR_MAINTAIN: 'HR_GEN_0003',

  // ---------- SYSTEM · cat 9000 ----------
  SYS_ACCESS: 'SYS_GEN_0001',
  SYS_USERS: 'SYS_GEN_0002',
  SYS_SECURITY: 'SYS_GEN_0003',
  SYS_BANK: 'SYS_GEN_0004',
  SYS_TAX: 'SYS_GEN_0005',
  SYS_COMPANY: 'SYS_GEN_0006', // NUEVO (empresa/parámetros/SMTP/logo)
  SYS_TECH: 'SYS_GEN_0007', // NUEVO (IA/Salvaguarda, técnico)

  // ---------- SYSTEM · cat 9001 Certificados ----------
  CERT_ACCESS: 'CERT_GEN_0001',
  CERT_MANAGE: 'CERT_GEN_0002', // subir/eliminar
  CERT_USERS: 'CERT_GEN_0003', // NUEVO (ver usuarios autorizados)

  // ---------- REPORTING · cat 4000 ----------
  RPT_SALES: 'REPORTING_GEN_0002', // bueno (sin typo)
  RPT_EXPORT: 'REPORTING_GEN_0004', // NUEVO (descargar/excel)

  // ---------- TPV · cat 5000 General TPV (NUEVA categoría) ----------
  TPV_CLOSE_CASH: 'TPV_GEN_0001', // cerrar caja (termina la apertura)
  TPV_REFUND: 'TPV_GEN_0002', // devolver tickets (total o parcial)
} as const;

/** Entrar en la portada de un módulo: basta con poder abrir alguna de sus secciones. La portada enseña solo las que tiene cada uno. */
export const SALES_SECTIONS: string[] = [PERM.SALES_OPTIONS, PERM.SALES_NAV_QUOTES, PERM.SALES_NAV_ORDERS, PERM.SALES_NAV_DELIVERY, PERM.SALES_NAV_INVOICES, PERM.SALES_NAV_CREDIT, PERM.SALES_NAV_PRICELIST, PERM.SALES_SETTINGS];
export const PURCHASE_SECTIONS: string[] = [PERM.PURCHASE_OPTIONS, PERM.PURCHASE_NAV_ORDERS, PERM.PURCHASE_NAV_DELIVERY, PERM.PURCHASE_NAV_INVOICES, PERM.PURCHASE_SETTINGS];

/**
 * Permisos que el Back solo exige con la puerta en ENFORCE. Él mismo dice cuáles no exige todavía; con un Back anterior, que no lo dice, ninguno.
 */
export const STAGED_PERMISSIONS: string[] = [PERM.WAREHOUSE_ENTRIES, PERM.WAREHOUSE_ISSUES, PERM.WAREHOUSE_TRANSFERS, PERM.WAREHOUSE_INVENTORY, PERM.MANUFACTURING_PUBLISH, PERM.MANUFACTURING_AI, PERM.SALES_AI, PERM.PURCHASE_AI, PERM.PURCHASE_AI_APPLY];

export type PermissionCode = (typeof PERM)[keyof typeof PERM];

/** Códigos legacy que ya existen en BBDD de clientes: no usar en código nuevo. */
export const LEGACY_PERM = {
  /** Typo histórico, usar PERM.RPT_SALES. */
  RPT_SALES_TYPO: 'REPORTINNG_GEN_0002',
  /** 3 dígitos, usar ENTI_CON_NOTES / ENTI_CON_DOCS. */
  ENTI_CON_NOTES_OLD: 'ENTI_CON_003',
  ENTI_CON_DOCS_OLD: 'ENTI_CON_004',
} as const;

/** Módulos del catálogo `security` (post-migración V2026092501 + V2026100303). */
export const MODULES = {
  ENTITIES: 'ENTITIES',
  PRODUCTS: 'PRODUCTS',
  SALES: 'SALES',
  PURCHASES: 'PURCHASES',
  TASKS: 'TASKS',
  MANUFACTURING: 'MANUFACTURING',
  WAREHOUSE: 'WAREHOUSE',
  SYSTEM: 'SYSTEM',
  REPORTING: 'REPORTING',
} as const;

export type ModuleCode = (typeof MODULES)[keyof typeof MODULES];

/** Grupo "Usuarios / TPVs": el único que entra al TPV, siempre por PIN. */
export const TPV_GROUP_ID = 3;
