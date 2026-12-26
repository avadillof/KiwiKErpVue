import { backendUrl } from './backendUrl';

export interface CompanyBrand { nameCompany: string; cifCompany: string; sloganCompany: string; urlLogoCompany: string; toastDuration: number; paginationTable: number; secured?: boolean }

/** Nombre y logo de la empresa, lo único que se ve antes de entrar. Con un Back que aún no lo tiene, los parámetros de siempre. */
export async function fetchCompanyBrand(): Promise<CompanyBrand> {
  let response = await fetch(backendUrl('/WebGetCompanyBrand'));
  if (response.status === 404) response = await fetch(backendUrl('/WebGetParameters'));
  if (!response.ok) throw new Error('Error al conectar con el servidor de parámetros');
  return response.json();
}
