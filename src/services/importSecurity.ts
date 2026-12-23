import { PERM } from './Frm_Main/permissions';

type PermissionReader = { hasPermission: (code: string) => boolean };

/** Import permission supplements ordinary editing; it never grants editing by itself. */
export function canImportMasterData(security: PermissionReader, resource: 'entities' | 'products'): boolean {
    const permissions = resource === 'entities'
        ? [PERM.ENTI_GEN_EDIT, PERM.ENTI_GEN_IMPORT]
        : [PERM.PROD_EDIT, PERM.PROD_IMPORT];
    return permissions.every(code => security.hasPermission(code));
}

/** El importador de ingeniería crea lo mismo que esas cuatro pantallas: hacen falta sus permisos. */
export function canImportEngineering(security: PermissionReader): boolean {
    return [PERM.MANUFACTURING_PRODUCTS, PERM.MANUFACTURING_BOM, PERM.MANUFACTURING_PHASES, PERM.MANUFACTURING_WORK_CENTERS].every(code => security.hasPermission(code));
}
