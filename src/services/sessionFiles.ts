/** Archivos del Back. Se piden con la sesión en su cabecera y se abren desde el navegador, así que la dirección nunca lleva un acceso. */
const KEEP = 10 * 60 * 1000;

/** Por qué ha respondido que no, para enseñarlo tal cual. */
export async function refusal(response: Response, fallback: string): Promise<string> {
  const reason = response.headers.get('Content-Type')?.startsWith('text/plain') ? (await response.text()).trim() : '';
  if (response.status === 401) return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
  if (reason && reason.length < 400 && !/^\s*[<{]/.test(reason)) return reason;
  if (response.status === 403) return 'No tienes permiso para esta operación.';
  if (response.status === 404) return 'Ya no existe.';
  return fallback;
}

export async function sessionBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (response.ok) return response.blob();
  throw new Error(await refusal(response, 'No se ha podido abrir el archivo.'));
}

/**
 * Abre un archivo en otra pestaña. La pestaña se abre en el mismo clic, para que el navegador no la bloquee, y el archivo llega después; si no se puede abrir, lo
 * dice ella misma. `ready`: pestaña ya abierta, cuando antes hay que generar el archivo.
 */
export async function openSessionFile(url: string, ready?: Window | null): Promise<void> {
  const tab = ready ?? window.open('', '_blank');
  const say = (text: string) => {
    if (!tab || tab.closed) return;
    tab.document.title = 'KiwiKERP';
    tab.document.body.style.cssText = 'font:15px system-ui,sans-serif;color:#334155;padding:2rem';
    tab.document.body.textContent = text;
  };
  if (tab) tab.opener = null;
  say('Abriendo el documento…');
  try {
    const file = URL.createObjectURL(await sessionBlob(url));
    window.setTimeout(() => URL.revokeObjectURL(file), KEEP);
    if (tab && !tab.closed) tab.location.href = file;
    else if (!tab) {
      const link = document.createElement('a');
      link.href = file;
      link.target = '_blank';
      link.click();
    }
  } catch (error) {
    say(error instanceof Error ? error.message : 'No se ha podido abrir el archivo.');
  }
}
