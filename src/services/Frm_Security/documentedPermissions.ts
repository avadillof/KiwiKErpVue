import { PERM } from '@/services/Frm_Main/permissions';

/** Por qué se pide un motivo al conceder un permiso y un ejemplo de motivo. Qué permisos lo piden lo decide el Back. */
export interface DocumentedPermission { why: string; example: string }

const TEXTS: Record<string, DocumentedPermission> = {
  [PERM.TASK_VIEW_ALL]: { why: 'Permite ver las tareas de otras personas, no solo las suyas.', example: 'coordina las tareas de taller.' },
  [PERM.TASK_EDIT_OTHERS]: { why: 'Permite cambiar tareas que llevan otras personas.', example: 'sustituye al responsable de proyectos en sus vacaciones.' },
  [PERM.TASK_REASSIGN_OTHERS]: { why: 'Permite pasar a otra persona tareas que no son suyas.', example: 'reparte el trabajo del equipo cada mañana.' },
  [PERM.TASK_HOURS_OTHERS]: { why: 'Permite anotar y borrar horas de otras personas, que cuentan para facturar.', example: 'pasa los partes de horas del equipo.' },
  [PERM.WAREHOUSE_INVENTORY]: { why: 'Permite cambiar las existencias a mano: ajustes de inventario y existencia inicial, sin un documento que los respalde.', example: 'hace el recuento de inventario del almacén central.' },
  [PERM.MANUFACTURING_PUBLISH]: { why: 'Permite publicar o retirar rutas y listas de materiales, que son las que usa el taller para fabricar.', example: 'es responsable de ingeniería y aprueba las revisiones.' },
  [PERM.MANUFACTURING_BULK_CANCEL]: { why: 'Permite anular muchas órdenes de fabricación de una vez, y eso no se puede deshacer.', example: 'es responsable de planificación y retira las órdenes de pedidos cancelados.' },
  [PERM.PURCHASE_AI_APPLY]: { why: 'Permite guardar en las compras lo que propone la inteligencia artificial.', example: 'revisa las propuestas de compra antes de aplicarlas.' },
};

const OTHER: DocumentedPermission = { why: 'Es un permiso delicado.', example: 'lo necesita para su puesto de responsable.' };

export const documentedPermission = (code: string | undefined): DocumentedPermission => TEXTS[code ?? ''] ?? OTHER;
