import axios from 'axios';
import { defineStore } from 'pinia';
import { backendUrl } from '@/services/backendUrl';
import { STAGED_PERMISSIONS } from '@/services/Frm_Main/permissions';

const defaultApplicationModules = () => ({
  SALES: true,
  PURCHASES: true,
  WAREHOUSE: true,
  MANUFACTURING: true,
  TASKS: true,
  REPORTS: true,
  HR: true
});

const defaultApplicationModuleOrder = () => [
  'SALES',
  'PURCHASES',
  'WAREHOUSE',
  'MANUFACTURING',
  'TASKS',
  'REPORTS',
  'HR'
];

export const useSecurityStore = defineStore('security', {
  state: () => ({
    admin: false,
    modules: [] as any[],
    categories: [] as any[],
    attributes: [] as any[],
    notEnforced: STAGED_PERMISSIONS as string[],
    applicationModules: defaultApplicationModules() as Record<string, boolean>,
    applicationModuleOrder: defaultApplicationModuleOrder() as string[],
    applicationModulesLoaded: false,
    loaded: false
  }),

  actions: {
    clearSecurity() {
      this.admin = false;
      this.modules = [];
      this.categories = [];
      this.attributes = [];
      this.notEnforced = STAGED_PERMISSIONS;
      this.applicationModules = defaultApplicationModules();
      this.applicationModuleOrder = defaultApplicationModuleOrder();
      this.applicationModulesLoaded = false;
      this.loaded = false;
    },

    async loadSecurity(userPk: number) {
      this.clearSecurity();

      const response = await axios.post(backendUrl('/WebLoadSecurityUser'), {
        pkid: userPk
      });

      this.admin = response.data.admin;
      this.modules = response.data.modules;
      this.categories = response.data.categories;
      this.attributes = response.data.attributes;
      this.notEnforced = response.data.notEnforced ?? STAGED_PERMISSIONS;

      try {
        const moduleResponse = await axios.get(backendUrl('/WebApplicationModules'));
        this.setApplicationModules(moduleResponse.data);
      } catch {
        // Durante un despliegue escalonado se mantienen todos los módulos
        // disponibles hasta que exista el nuevo endpoint.
        this.applicationModules = defaultApplicationModules();
        this.applicationModuleOrder = defaultApplicationModuleOrder();
        this.applicationModulesLoaded = true;
      }

      this.loaded = true;
    },

    setApplicationModules(items: any[]) {
      const modules = defaultApplicationModules();
      const sortedItems = [...(items || [])].sort((left, right) =>
        Number(left?.order ?? 999) - Number(right?.order ?? 999)
      );
      const order: string[] = [];
      for (const item of sortedItems) {
        const code = String(item?.code || '').toUpperCase();
        if (Object.prototype.hasOwnProperty.call(modules, code)) {
          modules[code as keyof typeof modules] = item?.enabled !== false;
          if (!order.includes(code)) order.push(code);
        }
      }
      this.applicationModules = modules;
      this.applicationModuleOrder = [
        ...order,
        ...defaultApplicationModuleOrder().filter((code) => !order.includes(code))
      ];
      this.applicationModulesLoaded = true;
    },

    applicationModulePosition(code?: string): number {
      if (!code) return Number.MAX_SAFE_INTEGER;
      const position = this.applicationModuleOrder.indexOf(String(code).toUpperCase());
      return position < 0 ? Number.MAX_SAFE_INTEGER : position;
    },

    isApplicationModuleEnabled(code?: string): boolean {
      if (!code) return true;
      return this.applicationModules[String(code).toUpperCase()] !== false;
    },

    hasModule(module: string): boolean {
      if (this.admin) return true;
      return this.modules.some((item) => item.module === module && item.active);
    },

    hasCategory(categoryPk: number): boolean {
      if (this.admin) return true;
      return this.categories.some((item) => item.categoryPk === categoryPk && item.active);
    },

    hasPermission(code: string): boolean {
      if (this.admin || this.notEnforced.includes(code)) return true;

      // Compatibilidad con los códigos antiguos que permanecen en algunas bases.
      const aliases: string[] = [code];
      if (code === 'ENTI_CON_0003') aliases.push('ENTI_CON_003');
      if (code === 'ENTI_CON_0004') aliases.push('ENTI_CON_004');
      if (code === 'REPORTING_GEN_0002') aliases.push('REPORTINNG_GEN_0002');

      return this.attributes.some((attribute) => aliases.includes(attribute.code) && attribute.active);
    }
  }
});
