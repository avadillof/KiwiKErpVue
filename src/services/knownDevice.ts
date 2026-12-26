/**
 * Marca de equipo conocido. El Back la entrega al entrar y solo sirve para contar los intentos de este equipo aparte de los de un desconocido: así nadie de
 * fuera puede dejar a un usuario esperando. No es una sesión ni da acceso a nada.
 */
export const DEVICE_HEADER = 'X-KERP-Device';
const KEY = 'kiwik.device';
const MAX = 20;

/** Una por usuario, la más reciente delante. */
export function withMark(marks: string[], mark: string): string[] {
  const user = mark.split('.')[0];
  return [mark, ...marks.filter((other) => other.split('.')[0] !== user)].slice(0, MAX);
}

function read(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((mark) => typeof mark === 'string' && /^\d+\.[\w.-]+$/.test(mark)) : [];
  } catch {
    return []; // sin almacenamiento se entra igual
  }
}

export function deviceHeaders(): Record<string, string> {
  const marks = read();
  return marks.length ? { [DEVICE_HEADER]: marks.join(',') } : {};
}

export function rememberDevice(mark: string | null | undefined): void {
  if (!mark) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(withMark(read(), mark)));
  } catch {
    /* sin almacenamiento se entra igual */
  }
}
