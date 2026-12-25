/** Secciones de la pestaña de fabricación de la ficha: qué se enseña y qué falta en cada una. Solo presentación. */
export type FichaSection = { key: string; group: string; label: string; icon: string; description: string; status?: string; warn?: boolean };

export type ManufacturingFacts = {
  phantom: boolean;
  natureLabel: string;
  process: boolean;
  phases: number;
  applicablePhases: number;
  pendingTimes: number;
  bomRevision: string | null;
  bomLines: number;
  bomInvalid: number;
  deliveryLabel: string;
  deliveryWarn: boolean;
  certificate: boolean;
  quality: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Un conjunto fantasma no tiene ruta, entrega a fases ni controles propios: esas secciones no se enseñan. */
export function manufacturingSections(f: ManufacturingFacts): FichaSection[] {
  const definition = "Definición";
  const materials = "Materiales";
  const control = "Calidad";
  const list: Array<FichaSection | false> = [
    { key: "general", group: definition, label: "General", icon: "pi pi-cog", description: "Cómo se comporta la pieza en fabricación y qué hay ahora en curso.", status: f.natureLabel },
    !f.phantom && {
      key: "proceso", group: definition, label: "Proceso y tiempos", icon: "pi pi-directions",
      description: "Proceso preferente y tiempos teóricos de cada fase para esta pieza.",
      status: !f.process ? "Sin proceso" : f.pendingTimes ? plural(f.pendingTimes, "tiempo sin definir", "tiempos sin definir") : `${f.applicablePhases} de ${plural(f.phases, "fase", "fases")}`,
      warn: !f.process || f.pendingTimes > 0,
    },
    {
      key: "materiales", group: materials, label: "Lista de materiales", icon: "pi pi-sitemap",
      description: "Componentes de la pieza y revisiones de la lista.",
      status: f.bomInvalid ? plural(f.bomInvalid, "línea no válida", "líneas no válidas") : f.bomRevision ? `Rev. ${f.bomRevision}, ${plural(f.bomLines, "componente", "componentes")}` : f.bomLines ? "Sin guardar" : "Sin lista",
      warn: f.bomInvalid > 0 || !f.bomRevision,
    },
    !f.phantom && {
      key: "entrega", group: materials, label: "Entrega a fases", icon: "pi pi-truck",
      description: "Cuándo se prepara cada componente y en qué fase se consume.",
      status: f.process && f.bomLines ? f.deliveryLabel : !f.process ? "Falta el proceso" : "Falta la lista",
      warn: f.process && f.bomLines > 0 && f.deliveryWarn,
    },
    !f.phantom && {
      key: "calidad", group: control, label: "Calidad y certificados", icon: "pi pi-verified",
      description: "Controles y certificados que exige la pieza.",
      status: [f.quality && "Control de calidad", f.certificate && "Certificado"].filter(Boolean).join(" y ") || "Sin requisitos",
    },
  ];
  return list.filter((item): item is FichaSection => !!item);
}

/** Documentación del artículo, se fabrique o no. Cada apartado llega solo si la persona puede consultarlo. */
export function documentSections(f: { sheet?: { status: string; warn: boolean }; drawings?: { status: string; warn: boolean }; certificates?: { status: string; warn: boolean }; files?: { count: number | null } }): FichaSection[] {
  const group = "Documentación";
  const list: Array<FichaSection | false> = [
    !!f.sheet && {
      key: "ficha", group, label: "Ficha técnica", icon: "pi pi-file-pdf",
      description: "Documento técnico del artículo, con sus revisiones y su PDF.",
      status: f.sheet.status, warn: f.sheet.warn,
    },
    !!f.drawings && {
      key: "planos", group, label: "Planos", icon: "pi pi-compass",
      description: "Planos en PDF del artículo, por categorías y con sus revisiones.",
      status: f.drawings.status, warn: f.drawings.warn,
    },
    !!f.certificates && {
      key: "certificados", group, label: "Certificados", icon: "pi pi-verified",
      description: "Qué certificados necesita el artículo y desde cuándo son obligatorios.",
      status: f.certificates.status, warn: f.certificates.warn,
    },
    !!f.files && {
      key: "documentos", group, label: "Otros documentos", icon: "pi pi-paperclip",
      description: "Manuales y demás archivos adjuntos al artículo.",
      status: f.files.count === null ? "" : f.files.count ? plural(f.files.count, "documento", "documentos") : "Sin documentos",
    },
  ];
  return list.filter((item): item is FichaSection => !!item);
}

export function fileSize(bytes: number): string {
  if (!bytes) return "0 bytes";
  const power = Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** power).toLocaleString("es-ES", { maximumFractionDigits: power ? 1 : 0 })} ${["bytes", "KB", "MB", "GB"][power]}`;
}

export function groupSections(sections: FichaSection[]) {
  const groups: Array<{ label: string; items: FichaSection[] }> = [];
  for (const section of sections) {
    const group = groups.find((item) => item.label === section.group);
    if (group) group.items.push(section);
    else groups.push({ label: section.group, items: [section] });
  }
  return groups;
}
