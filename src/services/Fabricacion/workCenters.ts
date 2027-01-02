/** Centros de trabajo: lo que comparten su maestro, su ficha y el asistente CAD. */
export type WorkCenter = {
  pkid: number | null;
  code: string;
  name: string;
  description: string;
  type: string;
  hourlyCost: number | null;
  simultaneousCapacity?: number;
  activeMachines?: number;
  external: boolean;
  active: boolean;
  phaseCount?: number;
};

export const WORK_CENTER_TYPES = [
  { value: "MACHINE", label: "Máquina" },
  { value: "WORKSTATION", label: "Puesto de trabajo" },
  { value: "LINE", label: "Línea" },
  { value: "AREA", label: "Área" },
  { value: "EXTERNAL", label: "Centro externo" },
];
