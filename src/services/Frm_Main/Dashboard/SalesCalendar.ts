import axios from 'axios';
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { backendUrl } from '@/services/backendUrl';
import { useAuthStore } from '@/stores/authStore';
import { useSecurityStore } from '@/stores/securityStore';
import { PERM } from '@/services/Frm_Main/permissions';
import { commercialAccess } from './commercialAccess';

export interface SalesCalendarEvent {
  type: 'invoice' | 'order' | 'quote' | 'delivery' | 'task' | 'purchase_invoice' | 'purchase_delivery' | 'manufacturing_buy' | 'manufacturing_order';
  pkid: number;
  code: string;
  date: string;
  entity: string;
  total: number | null;
  state: string;
}

export const CALENDAR_TYPES: Record<string, { label: string; icon: string; color: string; route: string }> = {
  invoice: { label: 'Cobros', icon: 'pi pi-receipt', color: '#c0446a', route: 'Facturas' },
  order: { label: 'Entregas', icon: 'pi pi-shopping-cart', color: '#d9822b', route: 'Pedidos' },
  quote: { label: 'Presupuestos', icon: 'pi pi-file-edit', color: '#7c5cbf', route: 'Presupuestos' },
  delivery: { label: 'Albaranes', icon: 'pi pi-box', color: '#2875b6', route: 'Albaranes' },
  purchase_invoice: { label: 'Pagos', icon: 'pi pi-wallet', color: '#b74267', route: 'FacturasCompra' },
  purchase_delivery: { label: 'Recepciones', icon: 'pi pi-truck', color: '#c96a1e', route: 'AlbaranesCompra' },
  task: { label: 'Vencimientos', icon: 'pi pi-clipboard', color: '#648506', route: 'Tareas' },
  manufacturing_buy: { label: 'Pedir material', icon: 'pi pi-shopping-bag', color: '#b45309', route: 'FabricacionOrdenes' },
  manufacturing_order: { label: 'OF objetivo', icon: 'pi pi-wrench', color: '#0f766e', route: 'FabricacionOrdenes' }
};

export const CALENDAR_WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const CALENDAR_AREAS = [
  { label: 'Ventas', types: ['invoice', 'order', 'quote', 'delivery'] },
  { label: 'Compras', types: ['purchase_invoice', 'purchase_delivery'] },
  { label: 'Fabricación', types: ['manufacturing_buy', 'manufacturing_order'] },
  { label: 'Tareas', types: ['task'] }
];

const SALES_AREA_TYPES = ['invoice', 'order', 'quote', 'delivery'];
const PURCHASES_AREA_TYPES = ['purchase_invoice', 'purchase_delivery'];
const MANUFACTURING_AREA_TYPES = ['manufacturing_buy', 'manufacturing_order'];

const EVENT_QUERY_KEYS: Record<SalesCalendarEvent['type'], string> = {
  quote: 'quoteId',
  order: 'orderId',
  invoice: 'invoiceId',
  delivery: 'deliveryId',
  purchase_invoice: 'purchaseInvoiceId',
  purchase_delivery: 'purchaseDeliveryId',
  task: 'taskId',
  manufacturing_buy: 'cuandoPedir',
  manufacturing_order: 'orderId'
};

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function useSalesCalendar() {
  const auth = useAuthStore();
  const security = useSecurityStore();
  const router = useRouter();

  // Cada uno ve en el calendario lo que puede abrir en su módulo; el Back aplica la misma regla.
  const can = computed(() => commercialAccess(security));
  const visibleTypes = computed(() => {
    const c = can.value;
    return Object.entries({ quote: c.quotes, order: c.orders, invoice: c.invoices, delivery: c.deliveries, purchase_invoice: c.purchaseInvoices, purchase_delivery: c.purchaseDeliveries,
      manufacturing_buy: canManufacturing.value, manufacturing_order: canManufacturing.value, task: canTasks.value }).filter(([, yes]) => yes).map(([type]) => type);
  });
  // Las rectificativas no salen en el calendario: quien solo entra en ellas no lo pide.
  const canSales = computed(() => can.value.quotes || can.value.orders || can.value.invoices || can.value.deliveries);
  const canPurchases = computed(() => can.value.purchases);
  const canTasks = computed(() => security.isApplicationModuleEnabled('TASKS') && security.hasPermission(PERM.TASK_ACCESS));
  const canManufacturing = computed(() => security.isApplicationModuleEnabled('MANUFACTURING') && security.hasPermission(PERM.MANUFACTURING_ACCESS) && security.hasPermission(PERM.MANUFACTURING_ORDERS));

  const anchor = ref<Date>(startOfMonth(new Date()));
  const events = ref<SalesCalendarEvent[]>([]);
  const area = ref<'all' | 'sales' | 'purchases' | 'manufacturing'>('all');

  const visibleEvents = computed(() => {
    const enabledEvents = events.value.filter((item) => visibleTypes.value.includes(item.type));
    if (area.value === 'sales') return enabledEvents.filter((item) => SALES_AREA_TYPES.includes(item.type) || item.type === 'task');
    if (area.value === 'purchases') return enabledEvents.filter((item) => PURCHASES_AREA_TYPES.includes(item.type) || item.type === 'task');
    if (area.value === 'manufacturing') return enabledEvents.filter((item) => MANUFACTURING_AREA_TYPES.includes(item.type) || item.type === 'task');
    return enabledEvents;
  });

  const byDay = computed(() => {
    const map = new Map<string, SalesCalendarEvent[]>();
    for (const item of visibleEvents.value) {
      if (!item || !item.date) continue;
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  });

  const loading = ref(false);
  const error = ref('');
  const panelVisible = ref(false);
  const panelDate = ref<string | null>(null);

  const monthsModel = computed(() => [buildMonth(anchor.value), buildMonth(addMonths(anchor.value, 1))]);

  const rangeLabel = computed(() => monthsModel.value.map((m) => m.label).join(' · '));

  function buildMonth(firstDay: Date) {
    const year = firstDay.getFullYear();
    const month = firstDay.getMonth();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const total = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let day = 1; day <= total; day++) cells.push(new Date(year, month, day));
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return { key: `${year}-${month}`, label: monthLabel(firstDay), weeks };
  }

  function addMonths(date: Date, amount: number): Date {
    return new Date(date.getFullYear(), date.getMonth() + amount, 1);
  }

  function monthLabel(date: Date): string {
    const text = date.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function dayEvents(date: Date | null): SalesCalendarEvent[] {
    if (!date) return [];
    return byDay.value.get(isoDay(date)) ?? [];
  }

  function dayCounts(date: Date | null) {
    const counts = new Map<string, number>();
    for (const item of dayEvents(date)) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
    return Array.from(counts.entries()).map(([type, count]) => ({ type, count, color: CALENDAR_TYPES[type]?.color ?? '#94a3b8' }));
  }

  const panelEvents = computed(() => (panelDate.value ? byDay.value.get(panelDate.value) ?? [] : []));

  const panelTitle = computed(() => {
    if (!panelDate.value) return 'Detalle del día';
    const date = new Date(`${panelDate.value}T00:00:00`);
    const text = date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  const panelGroups = computed(() => {
    const groups = new Map<string, SalesCalendarEvent[]>();
    for (const item of panelEvents.value) {
      const list = groups.get(item.type) ?? [];
      list.push(item);
      groups.set(item.type, list);
    }
    return Array.from(groups.entries()).map(([type, items]) => ({ type, meta: CALENDAR_TYPES[type], items }));
  });

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      const from = isoDay(anchor.value);
      const to = isoDay(new Date(anchor.value.getFullYear(), anchor.value.getMonth() + 2, 0));
      let commercial: SalesCalendarEvent[] = [];
      if (canSales.value || canPurchases.value) {
        const { data } = await axios.get(backendUrl('/WebGetSalesCalendarEvents'), {
          ...auth.portalRequestConfig(),
          params: { from, to }
        });
        commercial = Array.isArray(data?.events) ? data.events : [];
      }
      events.value = [...commercial, ...(canManufacturing.value ? await loadManufacturingEvents(from, to) : []), ...(canTasks.value ? await loadMyTaskEvents() : [])];
    } catch (e: any) {
      events.value = [];
      error.value = typeof e.response?.data === 'string' ? e.response.data : 'No se pudo cargar el calendario comercial.';
    } finally {
      loading.value = false;
    }
  }

  // Fabricación: fecha límite para pedir material y fecha objetivo de las OF confirmadas. Si falla, el resto del calendario se sigue viendo.
  async function loadManufacturingEvents(from: string, to: string): Promise<SalesCalendarEvent[]> {
    try {
      const { data } = await axios.get(backendUrl('/WebGetManufacturingCalendarEvents'), { ...auth.portalRequestConfig(), params: { from, to } });
      return Array.isArray(data?.events) ? data.events : [];
    } catch {
      return [];
    }
  }

  async function loadMyTaskEvents(): Promise<SalesCalendarEvent[]> {
    try {
      const me = auth.user?.pkid;
      if (!me) return [];
      const { data } = await axios.get(backendUrl('/WebGetTasks'), {
        params: { userPkid: me, page: 0, size: 500 }
      });
      const list: any[] = Array.isArray(data) ? data : (data?.content ?? []);
      return list
        .filter((t) => t?.dueDate && (t.state === 'PLANIFICADA' || t.state === 'EN_CURSO' || t.state === 'EN_VALIDACION'))
        .map((t) => ({
          type: 'task' as const,
          pkid: Number(t.pkid),
          code: String(t.code ?? ''),
          date: String(t.dueDate).slice(0, 10),
          entity: String(t.name ?? ''),
          total: null,
          state: String(t.state ?? '')
        }));
    } catch {
      return [];
    }
  }

  function shift(amount: number) {
    anchor.value = addMonths(anchor.value, amount);
  }

  function goToday() {
    anchor.value = startOfMonth(new Date());
  }

  function openDay(date: Date | null) {
    if (!date || !dayEvents(date).length) return;
    panelDate.value = isoDay(date);
    panelVisible.value = true;
  }

  function goToEvent(event: SalesCalendarEvent) {
    const meta = CALENDAR_TYPES[event.type];
    if (!meta) return;
    panelVisible.value = false;
    const key = EVENT_QUERY_KEYS[event.type];
    router.push({ name: meta.route, query: key && event.pkid ? { [key]: String(event.pkid) } : {} });
  }

  function money(value: number | null): string {
    if (value == null) return '';
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(Number(value));
  }

  onMounted(load);
  watch(anchor, load);
  // Los permisos pueden llegar después que la pantalla.
  watch(() => security.loaded, (ready) => { if (ready) void load(); });

  return {
    anchor,
    area,
    canSales,
    canPurchases,
    canTasks,
    canManufacturing,
    visibleTypes,
    events,
    loading,
    error,
    panelVisible,
    panelDate,
    monthsModel,
    rangeLabel,
    weekdays: CALENDAR_WEEKDAYS,
    types: CALENDAR_TYPES,
    isoDay,
    dayEvents,
    dayCounts,
    panelTitle,
    panelGroups,
    shift,
    goToday,
    openDay,
    goToEvent,
    money,
    reload: load
  };
}
