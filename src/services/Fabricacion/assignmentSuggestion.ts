/**
 * Con qué máquina y operarios se abre el diálogo de asignar. Manda lo que ya esté fijado en la OT; lo que falte se rellena con la propuesta
 * del plan, siempre que la máquina esté disponible y la persona autorizada en ella. Solo es el valor inicial: nada se guarda sin confirmar.
 */
export type SuggestionInput = {
  pinnedMachineId: number | null;
  crewIds: number[];
  machines: { id: number }[];
  operators: { id: number; machineIds: string }[];
  plannedMachineId?: number | null;
  plannedCrewIds?: number[];
};

export function suggestAssignment(input: SuggestionInput): { machineId: number | null; crewIds: number[]; suggested: boolean } {
  const works = (operator: number, machine: number) =>
    input.operators.some((o) => o.id === operator && o.machineIds.split(",").includes(String(machine)));
  let machineId = input.pinnedMachineId;
  let crewIds = [...input.crewIds];
  const planned = input.plannedMachineId ?? null;
  // Un equipo ya fijado no se combina con una máquina en la que alguno no está autorizado.
  if (machineId == null && planned != null && input.machines.some((m) => m.id === planned) && crewIds.every((id) => works(id, planned))) machineId = planned;
  if (!crewIds.length && machineId != null && machineId === planned) crewIds = (input.plannedCrewIds ?? []).filter((id) => works(id, planned));
  return { machineId, crewIds, suggested: machineId !== input.pinnedMachineId || crewIds.length !== input.crewIds.length };
}
