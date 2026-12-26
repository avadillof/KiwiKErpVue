import { PERM } from './Frm_Main/permissions';

/** Lo que el Back pide para cambiar notas y documentos, para no enseñar botones que va a rechazar. El Back decide siempre. */
const NOTES: Record<string, string> = {
  SALES_ALBARANES: PERM.DELIV_EDIT, SALES_INVOICES: PERM.INV_EDIT, SALES_RECINVOICES: PERM.CREDIT_EDIT,
  PURCHASES_ORDERS: PERM.PURCHASE_ORDER_EDIT, PURCHASES_ALBARANES: PERM.PURCHASE_DELIV_EDIT, PURCHASES_INVOICES: PERM.PURCHASE_INV_EDIT,
  ENTITIE: PERM.ENTI_GEN_EDIT, CONTACTS: PERM.ENTI_CON_EDIT, PRODUCT_PRODUCT: PERM.PROD_EDIT, CATEGORIES: PERM.FAM_EDIT,
};
const UPLOAD: Record<string, string> = {
  ATTACHEMENTS_PRODUCTS_DOCUMENTS: PERM.PROD_DOC_UPLOAD,
  ATTACHEMENTS_MANUFACTURINGPROCESSES_DOCUMENTS: PERM.MANUFACTURING_PHASES,
  ATTACHEMENTS_TASKS_DOCUMENTS: PERM.TASK_EDIT,
};
const REMOVE: Record<string, string> = {
  ...UPLOAD,
  ATTACHEMENTS_PRODUCTS_DOCUMENTS: PERM.PROD_DOC_DELETE,
  ATTACHEMENTS_MANUFACTURING_TRACEABILITY: PERM.MANUFACTURING_ORDERS,
};
type Has = (code: string) => boolean;
const allowed = (rule: string | undefined, has: Has) => !rule || has(rule);

/** Los pedidos y los presupuestos comparten tabla: basta con poder editar uno de los dos, y el Back mira cuál es. */
export const canEditNote = (table: string, has: Has) => table.toUpperCase() === 'SALES_ORDERS' ? has(PERM.QUOTE_EDIT) || has(PERM.ORDER_EDIT) : allowed(NOTES[table.toUpperCase()], has);
export const canUpload = (folder: string, has: Has) => allowed(UPLOAD[folder.toUpperCase()], has);
export const canRemove = (folder: string, has: Has) => allowed(REMOVE[folder.toUpperCase()], has);
