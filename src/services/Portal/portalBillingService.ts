import { backendUrl } from '@/services/backendUrl';
import { portalHttp } from '@/services/Portal/portalClient';

export interface PortalInvoice {
  pkid: number;
  code: string;
  date: string;
  reference?: string;
  net: number;
  tax: number;
  total: number;
  currency: string;
  collectedAmount: number;
  pendingAmount: number;
  paymentStatus: 'PAID' | 'PARTIAL' | 'PENDING';
  nextDueDate?: string | null;
  overdueAmount: number;
  pdfAvailable: boolean;
  facturaeAvailable: boolean;
  dues: Array<Record<string, any>>;
}

export interface PortalRectification {
  pkid: number;
  code: string;
  date: string;
  reference?: string;
  reason?: string;
  net: number;
  tax: number;
  total: number;
  currency: string;
  paid: boolean;
  invoiceCode?: string;
  sourceCode?: string;
  pdfAvailable: boolean;
}

export interface PortalBillingData {
  summary: { total: number; collected: number; pending: number; overdue: number; invoiceCount: number; rectificationCount: number };
  invoices: PortalInvoice[];
  rectifications: PortalRectification[];
}

export async function portalBilling(): Promise<PortalBillingData> {
  const { data } = await portalHttp.get(backendUrl('/WebPortalBilling'));
  return data as PortalBillingData;
}

async function download(path: string, filename: string) {
  const { data } = await portalHttp.get(backendUrl(path), { responseType: 'blob' });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const downloadPortalInvoicePdf = (row: PortalInvoice) =>
  download(`/WebPortalInvoicePdf/${row.pkid}`, `${row.code}.pdf`);
export const downloadPortalInvoiceFacturae = (row: PortalInvoice) =>
  download(`/WebPortalInvoiceFacturae/${row.pkid}`, `FACTURAE_${row.code}.xml`);
export const downloadPortalRectificationPdf = (row: PortalRectification) =>
  download(`/WebPortalRectificationPdf/${row.pkid}`, `${row.code}.pdf`);

export async function requestPortalInvoiceCorrection(invoiceId: number, reason: string) {
  const { data } = await portalHttp.post(backendUrl('/WebPortalInvoiceCorrectionRequest'), { invoiceId, reason });
  return data;
}
