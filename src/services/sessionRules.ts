/** Llamadas de antes de entrar o del Portal: tienen su propio acceso, y una sesión caducada no debe estorbarlas. */
const WITHOUT_SESSION = /^\/(?:WebLoginUser|WebTpv\/quickLogin|WebResetPasswordRequest|WebPasswordRecovery(?:Confirm)?|WebGetCompanyBrand|WebAppVersion|WebRequestPortalLink|WebPortal[^/]*|WebPush(?:Config|Pairing\/.*)|api\/installation(?:\/.*)?)(?:\/|$)/;

/** ¿Esta dirección es del Back de la instalación y lleva sesión? `back`: raíz del Back; `page`: dirección de la página. */
export function needsSession(url: string, back: string, page: string): boolean {
  let root: URL, target: URL;
  try {
    root = new URL(back, page);
    target = new URL(url, page);
  } catch {
    return false;
  }
  const base = root.pathname.replace(/\/+$/, '');
  if (target.origin !== root.origin || !target.pathname.startsWith(`${base}/`)) return false;
  return !WITHOUT_SESSION.test(target.pathname.slice(base.length));
}
