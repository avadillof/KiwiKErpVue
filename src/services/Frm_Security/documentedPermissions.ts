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
  [PERM.TECHNICAL_SHEETS_PUBLISH]: { why: 'Permite publicar plantillas y fichas técnicas, que son las que lee el taller.', example: 'es responsable de ingeniería y aprueba las fichas.' },
  [PERM.DRAWINGS_PUBLISH]: { why: 'Permite publicar planos, que son los que usa el taller para fabricar.', example: 'es responsable de la oficina técnica.' },
  [PERM.SYS_USERS]: { why: 'Permite crear usuarios y cambiar sus datos de acceso.', example: 'da de alta al personal nuevo.' },
  [PERM.SYS_SECURITY]: { why: 'Permite repartir a otros los permisos que esta persona ya tiene.', example: 'organiza los accesos del departamento de Ventas.' },
  [PERM.SYS_BANK]: { why: 'Permite cambiar las cuentas bancarias de la empresa, que salen en los documentos.', example: 'lleva la administración de la empresa.' },
  [PERM.SYS_TAX]: { why: 'Permite cambiar los impuestos que se aplican al facturar.', example: 'lleva la contabilidad.' },
  [PERM.SYS_COMPANY]: { why: 'Permite cambiar los datos de la empresa y sus ajustes generales.', example: 'mantiene los datos fiscales y el logotipo.' },
  [PERM.SYS_TECH]: { why: 'Permite usar las opciones técnicas y las revisiones con inteligencia artificial.', example: 'revisa las facturas con la IA.' },
  [PERM.CERTIFICATES_SETUP]: { why: 'Permite cambiar lo que exige Calidad: controles, límites, certificados y retención.', example: 'es responsable de Calidad.' },
  [PERM.CERTIFICATES_REGISTER]: { why: 'Permite registrar los certificados que llegan de fuera y las inspecciones externas.', example: 'recibe el material y archiva sus certificados.' },
  [PERM.CERTIFICATES_VALIDATE]: { why: 'Permite dar por buenos los certificados recibidos, y con eso liberar material.', example: 'es responsable de Calidad en recepción.' },
  [PERM.QUALITY_RESOLVE]: { why: 'Permite validar controles y decidir qué se hace con lo que no es conforme.', example: 'es responsable de Calidad en planta.' },
  [PERM.QUALITY_CONCESSION]: { why: 'Permite aceptar piezas o material que no cumplen lo exigido.', example: 'es quien firma las concesiones.' },
  [PERM.QUALITY_PORTAL_ACCESS]: { why: 'Permite dar entrada a personas de fuera en el Portal de Calidad.', example: 'coordina a los organismos de inspección.' },
};

const OTHER: DocumentedPermission = { why: 'Es un permiso delicado.', example: 'lo necesita para su puesto de responsable.' };

export const documentedPermission = (code: string | undefined): DocumentedPermission => TEXTS[code ?? ''] ?? OTHER;
