import { backendUrl } from './backendUrl';

/**
 * El logo guardado puede llevar «http://», de cuando se configuró la empresa. En una página https el navegador lo avisa o lo bloquea: el de esta instalación se pide por
 * donde se piden los demás datos y uno de otra web, por https. Lo guardado no cambia. Completa, porque también se usa en documentos que se abren aparte.
 */
export function logoAddress(stored?: string | null): string {
  const own = () => new URL(backendUrl('/base/logo.png'), window.location.href).href;
  if (!stored) return own();
  if (window.location.protocol !== 'https:' || !/^http:/i.test(stored)) return stored;
  return /\/base\/logo\.png(\?.*)?$/i.test(stored) ? own() : stored.replace(/^http:/i, 'https:');
}

export interface CompanyBrand { nameCompany: string; cifCompany: string; sloganCompany: string; urlLogoCompany: string; toastDuration: number; paginationTable: number; secured?: boolean }

/** Nombre y logo de la empresa, lo único que se ve antes de entrar. Con un Back que aún no lo tiene, los parámetros de siempre. */
export async function fetchCompanyBrand(): Promise<CompanyBrand> {
  let response = await fetch(backendUrl('/WebGetCompanyBrand'));
  if (response.status === 404) response = await fetch(backendUrl('/WebGetParameters'));
  if (!response.ok) throw new Error('Error al conectar con el servidor de parámetros');
  const brand: CompanyBrand = await response.json();
  return { ...brand, urlLogoCompany: logoAddress(brand.urlLogoCompany) };
}
