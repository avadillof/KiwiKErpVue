import { ref } from 'vue';

/** Por qué no se ha abierto una pantalla. Lo escribe el router y lo enseña App.vue. */
export const accessNotice = ref<string | null>(null);

type Attributes = { code?: string; description?: string }[];

/** «Gestionar ordenes de fabricacion» (MANUFACTURING_GEN_0007) o …: lo que hay que pedir a quien da los permisos. */
export function missingPermission(needed: string | string[], attributes: Attributes): string {
  const names = [needed].flat().map((code) => {
    const name = attributes.find((a) => a.code === code)?.description;
    return name ? `«${name}» (${code})` : code;
  });
  // Un apartado con muchos permisos posibles no se enumera entero.
  const list = names.length > 3 ? 'alguno de los permisos de sus apartados' : names.join(' o ');
  return `No tienes permiso para abrir esta pantalla. Te hace falta ${list}. Pídeselo a un administrador.`;
}
