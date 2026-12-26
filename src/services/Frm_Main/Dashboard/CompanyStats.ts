import axios from 'axios';
import { onMounted, ref, watch } from 'vue';
import { backendUrl } from '@/services/backendUrl';
import { useAuthStore } from '@/stores/authStore';
import { useSecurityStore } from '@/stores/securityStore';
import { commercialAccess } from './commercialAccess';

export const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function monthlyRow(quotes: Record<string, any> | null, orders: Record<string, any> | null, invoices: Record<string, any> | null) {
  const labels = MONTHS.slice();
  const quotesData = Array.from({ length: 12 }, (_, i) => Number(quotes?.monthlyTotal?.[i] ?? 0));
  const ordersData = Array.from({ length: 12 }, (_, i) => Number(orders?.monthlyTotal?.[i] ?? 0));
  const invoicesData = Array.from({ length: 12 }, (_, i) => Number(invoices?.monthly?.[i] ?? 0));
  return { labels, quotesData, ordersData, invoicesData };
}

export function useCompanyStats() {
  const auth = useAuthStore();
  const security = useSecurityStore();
  const loading = ref(false);
  const error = ref('');
  const quotes = ref<Record<string, any> | null>(null);
  const orders = ref<Record<string, any> | null>(null);
  const invoices = ref<Record<string, any> | null>(null);
  const rects = ref<Record<string, any> | null>(null);
  const topYear = new Date().getFullYear();
  const prevYear = topYear - 1;
  const prevInvoices = ref<Record<string, any> | null>(null);
  const topProducts = ref<Array<Record<string, any>>>([]);
  const topError = ref(false);
  const purchaseDeliveries = ref<Record<string, any> | null>(null);
  const purchaseInvoices = ref<Record<string, any> | null>(null);

  // Solo se piden las cifras de los apartados que el usuario puede abrir.
  const ask = (allowed: boolean, path: string, year?: number) => allowed
    ? axios.get(backendUrl(path), { ...(year ? { params: { year } } : {}), ...auth.portalRequestConfig() }).then((r) => r.data ?? null)
    : Promise.resolve(null);
  const settled = async (allowed: boolean, path: string, year?: number) => {
    try { return { data: await ask(allowed, path, year), failed: false }; } catch { return { data: null, failed: true }; }
  };

  async function load() {
    loading.value = true;
    error.value = '';
    const can = commercialAccess(security);
    const [q, o, i, r, previous, top, pd, pi] = await Promise.all([
      settled(can.quotes, '/WebGetSalesQuoteStatistics', topYear),
      settled(can.orders, '/WebGetSalesOrderStatistics', topYear),
      settled(can.invoices, '/WebGetSalesInvoiceStatistics', topYear),
      settled(can.credits, '/WebGetSalesRecInvoiceSummary', topYear),
      settled(can.invoices, '/WebGetSalesInvoiceStatistics', prevYear),
      settled(can.invoices, '/WebGetSalesTopProducts', topYear),
      settled(can.purchaseDeliveries, '/WebGetPurchasesDeliveryStatistics', topYear),
      settled(can.purchaseInvoices, '/WebGetPurchasesInvoiceStatistics'),
    ]);
    quotes.value = q.data;
    orders.value = o.data;
    invoices.value = i.data;
    rects.value = r.data;
    prevInvoices.value = previous.data;
    topProducts.value = Array.isArray(top.data?.top) ? top.data.top : [];
    topError.value = top.failed;
    purchaseDeliveries.value = pd.data;
    purchaseInvoices.value = pi.data;
    if ([q, o, i, r, pd, pi].some((x) => x.failed)) error.value = 'No se han podido cargar algunas estadísticas.';
    loading.value = false;
  }

  onMounted(load);
  // Los permisos pueden llegar después que la pantalla.
  watch(() => security.loaded, (ready) => { if (ready) void load(); });

  return {
    loading,
    error,
    quotes,
    orders,
    invoices,
    rects,
    topYear,
    prevYear,
    prevInvoices,
    topProducts,
    topError,
    purchaseDeliveries,
    purchaseInvoices,
    reload: load
  };
}
