import { hrGet, HrApiError } from "@/services/RecursosHumanos/hrApi";
import { MODE, named, type InspectionMode } from "./qualityControlsApi";

/** Ensayo o inspección que lleva un artículo en una fase de su ruta. Es lo que copiará una OF al confirmarse. */
export type PhaseTest = { phaseId: number; phaseCode: string; phase: string; code: string; name: string; external: boolean; mode: InspectionMode | null; place: string | null; body: string | null; /** Número de la operación, si solo va en una de las de su fase. */ operation?: number | null };

/** Sin permiso para ver Calidad no se señala nada: la ruta sigue siendo la misma. */
export async function phaseTests(productId: number): Promise<PhaseTest[]> {
  try { return await hrGet<PhaseTest[]>(`/WebQualityControls/products/${productId}/tests`); } catch (e) {
    if (e instanceof HrApiError && (e.status === 401 || e.status === 403)) return [];
    throw e;
  }
}
/** `sequence`: la misma fase puede repetirse, y la prueba puede ir solo en una. */
export const testsOf = (tests: PhaseTest[], phaseCode: string, sequence?: number) => tests.filter((t) => t.phaseCode === phaseCode && (t.operation == null || sequence === undefined || t.operation === sequence));
/** Ensayos cuya fase no está entre las que se aplican: la OF no se podrá confirmar. */
export const homeless = (tests: PhaseTest[], phaseCodes: string[]) => tests.filter((t) => !phaseCodes.includes(t.phaseCode));
/** «17,6 bar» no se parte entre dos líneas. */
export const whole = (name: string) => name.replace(/(\d) (?=\S)/g, "$1\u00a0").replace(/ (?=\d)/g, "\u00a0");
export const testHelp = (t: PhaseTest) => (t.external ? [`Inspección externa: ${t.name}`, named(MODE, t.mode), t.body].filter(Boolean).join(". ") : `Prueba en fábrica: ${t.name}`);
