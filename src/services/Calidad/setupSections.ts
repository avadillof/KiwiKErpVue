import type { FichaSection } from "@/services/Productos/fichaSections";

/** Lo que hay configurado, para resumirlo en el menú. Solo presentación. */
export type SetupFacts = {
  types: { active: boolean }[];
  templates: { current: unknown }[];
  requirements: { classId: number; excluded: boolean }[];
  retention: boolean;
  controls: { external: boolean; active: boolean; uses: number }[];
  rules: { excluded: boolean }[];
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Apartados de la configuración de Calidad, con lo que falta en cada uno. */
export function setupSections(f: SetupFacts): FichaSection[] {
  const certificates = "Certificados", controls = "Controles e inspecciones";
  const classes = new Set(f.requirements.filter((r) => !r.excluded).map((r) => r.classId)).size;
  const catalog = (external: boolean, none: string) => {
    const own = f.controls.filter((c) => c.external === external), loose = own.filter((c) => c.active && !c.uses).length;
    return { status: !own.length ? none : loose ? `${loose} sin aplicar` : plural(own.filter((c) => c.active).length, "activo", "activos"), warn: loose > 0 };
  };
  const external = catalog(true, "Ninguna");
  return [
    { key: "types", group: certificates, label: "Tipos de certificado", icon: "pi pi-verified", description: "Los certificados que usa tu empresa: quién los emite, qué amparan y qué impiden mientras faltan.", status: f.types.length ? plural(f.types.filter((t) => t.active).length, "activo", "activos") : "Ninguno" },
    { key: "templates", group: certificates, label: "Plantillas de certificado", icon: "pi pi-objects-column", description: "El documento de los certificados que emite tu empresa, con sus revisiones.", status: f.templates.length ? plural(f.templates.filter((t) => t.current).length, "vigente", "vigentes") : "Ninguna" },
    { key: "classes", group: certificates, label: "Requisitos por clase", icon: "pi pi-sitemap", description: "Lo que pide una clase lo heredan sus artículos y las clases que cuelgan de ella.", status: classes ? plural(classes, "clase", "clases") : "Ninguno" },
    { key: "retention", group: certificates, label: "Retener sin certificado", icon: "pi pi-shield", description: "Si los pedidos nuevos piden sus certificados y lo que entra sin validar queda retenido.", status: f.retention ? "Activado" : "Apagado", warn: !f.retention && f.types.length > 0 },
    { key: "factory", group: controls, label: "Controles en fábrica", icon: "pi pi-list-check", description: "Ensayos y comprobaciones que hace tu gente dentro de una fase.", ...catalog(false, "Ninguno") },
    { key: "external", group: controls, label: "Inspecciones externas", icon: "pi pi-id-card", description: "Las que hace un inspector, un cliente o un laboratorio.", ...external, status: external.status.replace(/activo/, "activa") },
    { key: "rules", group: controls, label: "Artículos y fases", icon: "pi pi-directions", description: "En qué clase o artículo y en qué fase se hace cada ensayo. El mismo puede ir en varias fases, cada una con su configuración. Cada orden los copia al confirmarse: los cambios valen para las que se confirmen desde ahora.", status: f.rules.length ? plural(f.rules.length, "asignación", "asignaciones") : "En ningún sitio" },
  ];
}
