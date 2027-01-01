export type TechnicalClass = { pkid: number; code: string; name: string; path: string; parentId: number | null; active: boolean; productCount?: number; childCount?: number; attributeCount?: number };
export type TechnicalAttribute = { pkid: number; classId: number; code: string; name: string; dataType: string; unit: string | null; required: boolean; inheritable: boolean; options: string | null; sortOrder: number };
/** Lo que ha cambiado en el mantenimiento, para que quien lo abrió ponga al día lo suyo. */
export type ClassChange = { disabled?: number; deleted?: number; attributes?: number };
