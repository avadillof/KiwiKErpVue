import { PERM } from '@/services/Frm_Main/permissions';

/**
 * Qué se ofrece en Tareas. Quien decide es el Back, que comprueba cada acción por su cuenta; esto evita enseñar lo que va a rechazar.
 * «Ver todas» solo deja mirar: cambiar, reasignar y anotar horas de otros van cada uno con su permiso.
 */
export type TaskOwners = { pkid: number | null; creatorPkid: number | null; userPkid: number | null };
type Can = (code: string) => boolean;

export const ownsTask = (task: TaskOwners, me: number | null) => me != null && (task.creatorPkid === me || task.userPkid === me);

export const canEditTask = (task: TaskOwners, me: number | null, can: Can) =>
  can(PERM.TASK_EDIT) && (!task.pkid || ownsTask(task, me) || can(PERM.TASK_EDIT_OTHERS));

/** Quién la hace. Al crearla lo elige quien la crea; después, su responsable. */
export const canReassignTask = (task: TaskOwners, me: number | null, can: Can) =>
  canEditTask(task, me, can) && (!task.pkid || (me != null && task.creatorPkid === me) || can(PERM.TASK_REASSIGN_OTHERS));

/** Quién la lleva: poner a otro al crearla es actuar por él. */
export const canSetResponsible = (task: TaskOwners, me: number | null, can: Can) =>
  task.pkid ? canReassignTask(task, me, can) : can(PERM.TASK_REASSIGN_OTHERS);

export const canDeleteTask = (task: TaskOwners, me: number | null, can: Can) =>
  can(PERM.TASK_DELETE) && (ownsTask(task, me) || can(PERM.TASK_EDIT_OTHERS));

export const canAddHours = (task: TaskOwners, me: number | null, can: Can) =>
  can(PERM.TASK_EDIT) && (canEditTask(task, me, can) || can(PERM.TASK_HOURS_OTHERS));

export const canTouchHours = (task: TaskOwners, worker: number | null, me: number | null, can: Can) =>
  canAddHours(task, me, can) && (worker === me || can(PERM.TASK_HOURS_OTHERS));
