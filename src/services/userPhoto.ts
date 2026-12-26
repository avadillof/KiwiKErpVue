import { shallowReactive } from 'vue';
import { backendUrl } from './backendUrl';
import { sessionBlob } from './sessionFiles';
import { useAuthStore } from '@/stores/authStore';

/** Fotos de los usuarios. Una imagen no puede llevar la sesión, así que se piden aparte y se guardan mientras dura la página. */
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const MISSING = 'data:,'; // no es una imagen: salta el @error de siempre y la pantalla pone las iniciales
const photos = shallowReactive(new Map<string, string>());
const asked = new Set<string>();

/** Lo que va en el `src`: transparente mientras llega. Se actualiza sola, y vuelve a pedirse cuando alguien cambia su foto. */
export function userPhoto(id: number | null | undefined): string {
  if (!id) return '';
  const auth = useAuthStore();
  const key = `${id}|${auth.photoTimestamp}|${auth.portalSession ? 1 : 0}`;
  if (!asked.has(key)) {
    asked.add(key);
    sessionBlob(backendUrl(`/gestdoc/users/${id}/photoPerfil.jpg?t=${auth.photoTimestamp}`))
      .then((file) => photos.set(key, URL.createObjectURL(file)))
      .catch(() => photos.set(key, MISSING));
  }
  return photos.get(key) ?? EMPTY;
}
