import { buildImportRows, createImportApi, normalizeHeader } from './entityImport';
import { parseImportDate } from './entityImport';
import type { CatalogOption, ImportField, SourceRow } from './entityImport';

export function suggestFamilyEquivalences(values: string[], families: CatalogOption[], canCreate: boolean): Record<string, number | string | null> {
    const choices: Record<string, number | string | null> = {};
    for (const value of values) {
        const name = value.trim();
        const matches = families.filter(f => f.label.trim().toLocaleLowerCase('es') === name.toLocaleLowerCase('es'));
        choices[name] = !name ? 0 : matches.length === 1 ? matches[0]!.id : matches.length > 1 ? null : canCreate ? 'CREATE' : null;
    }
    return choices;
}

export const productImportApi = createImportApi('WebProductImports');
export const productImportFields: ImportField[] = [
    { key: 'name', label: 'Descripción *', aliases: ['descripcion', 'nombre', 'articulo', 'producto', 'descripcion espanol'] },
    { key: 'descriptionEn', label: 'Descripción en inglés *', aliases: ['descripcion ingles', 'descripcion en ingles', 'description en', 'english description'] },
    { key: 'code', label: 'Código (vacío: generar)', aliases: ['codigo', 'referencia', 'codigo articulo', 'codigo producto', 'sku'] },
    { key: 'barcode', label: 'Código de barras', aliases: ['codigo de barras', 'codigo barras', 'ean', 'ean13', 'barcode'] },
    { key: 'productCategoryId', label: 'Tipo logístico *', aliases: ['tipo logistico', 'clase'], catalog: 'productCategories' },
    { key: 'categoryId', label: 'Tipo comercial *', aliases: ['tipo comercial', 'categoria'], catalog: 'categoryTypes' },
    { key: 'familyId', label: 'Familia', aliases: ['familia'], catalog: 'families' },
    { key: 'uomId', label: 'Unidad de venta *', aliases: ['unidad de venta', 'unidad venta', 'unidad', 'um'], catalog: 'units' },
    { key: 'uomIdPurchases', label: 'Unidad de compra *', aliases: ['unidad de compra', 'unidad compra'], catalog: 'units' },
    { key: 'salePrice', label: 'Precio base de venta (sin impuestos)', aliases: ['precio venta', 'precio de venta', 'precio base venta', 'pvp'] },
    { key: 'purchasePrice', label: 'Precio base de compra (sin impuestos)', aliases: ['precio compra', 'precio de compra', 'coste', 'costo'] },
    { key: 'saleTaxId', label: 'Impuesto de venta', aliases: ['impuesto venta', 'iva venta', 'iva'], catalog: 'taxes' },
    { key: 'purchaseTaxId', label: 'Impuesto de compra', aliases: ['impuesto compra', 'iva compra'], catalog: 'taxes' },
    { key: 'sale', label: 'Para vender', aliases: ['para vender', 'venta', 'vendible'] },
    { key: 'purchase', label: 'Para comprar', aliases: ['para comprar', 'compra', 'comprable'] },
    { key: 'technicalClassId', label: 'Clase de producto', aliases: ['clase de producto', 'clase producto', 'clase tecnica'], catalog: 'technicalClasses' },
    { key: 'supplyStrategy', label: 'Estrategia de suministro', aliases: ['estrategia de suministro', 'estrategia suministro', 'suministro'], catalog: 'supplyStrategies' },
    { key: 'manufacturingNature', label: 'Naturaleza de fabricación', aliases: ['naturaleza de fabricacion', 'naturaleza fabricacion', 'naturaleza'], catalog: 'manufacturingNatures' },
    { key: 'serialControl', label: 'Control por número de serie', aliases: ['control de serie', 'control por serie', 'numero de serie', 'serie', 'control por numero de serie'] },
    { key: 'lotControl', label: 'Control por lote', aliases: ['control de lote', 'control por lote', 'lote'] },
    { key: 'active', label: 'Activo', aliases: ['activo', 'active'] },
    { key: 'dateUp', label: 'Fecha de alta *', aliases: ['fecha alta', 'fecha de alta'] },
];

/** Mismos valores que la ficha del artículo. */
export const supplyStrategyOptions: CatalogOption[] = [
    { id: 'STANDARD', label: 'Producto estándar' }, { id: 'BUY', label: 'Compra directa' }, { id: 'MAKE', label: 'Fabricación interna' },
    { id: 'SUBCONTRACT', label: 'Fabricación externa' }, { id: 'MAKE_OR_BUY', label: 'Fabricación o compra' },
];
export const manufacturingNatureOptions: CatalogOption[] = [
    { id: 'PHYSICAL', label: 'Producto físico' }, { id: 'ASSEMBLY', label: 'Conjunto fabricado o montado' },
    { id: 'PHANTOM', label: 'Conjunto lógico (fantasma)' }, { id: 'MATERIAL', label: 'Componente o materia prima' },
];

export type TechnicalClass = CatalogOption & { code?: string };
export type TechnicalAttribute = CatalogOption & { classId: number; dataType: string; unit?: string | null; required: boolean; inheritable: boolean };

/** Características de las clases elegidas (propias o heredadas), cada una como un campo más que se puede relacionar con una columna. */
export function technicalAttributeFields(classIds: unknown[], classes: TechnicalClass[], attributes: TechnicalAttribute[]): (ImportField & { attribute: TechnicalAttribute })[] {
    const found = new Map<string, ImportField & { attribute: TechnicalAttribute }>();
    for (const start of new Set(classIds)) {
        const ancestors: unknown[] = [];
        for (let id: unknown = start; id != null && ancestors.length < 20 && !ancestors.includes(id); id = classes.find(c => c.id === id)?.parentId) ancestors.push(id);
        for (const a of attributes) {
            if (a.classId !== start && !(a.inheritable && ancestors.includes(a.classId))) continue;
            const key = `attr:${a.id}`;
            found.set(key, { key, label: `${a.label}${a.unit ? ` (${a.unit})` : ''}${a.required ? ' · obligatoria si se fabrica' : ''}`, aliases: [normalizeHeader(a.label)], attribute: a });
        }
    }
    return [...found.values()];
}

/** Valor de una característica en el formato que guarda la ficha. */
export function technicalAttributeValue(attribute: TechnicalAttribute, raw: string, number?: number): string {
    const value = raw.trim();
    if (!value) return '';
    if (attribute.dataType === 'NUMBER') return number !== undefined ? String(number) : value;
    if (attribute.dataType === 'DATE') return parseImportDate(value);
    if (attribute.dataType === 'BOOLEAN') {
        const answer = normalizeHeader(value);
        if (['si', 's', 'yes', 'true', '1', 'verdadero'].includes(answer)) return 'true';
        if (['no', 'n', 'false', '0', 'falso'].includes(answer)) return 'false';
        throw new Error('usa Sí o No.');
    }
    return value;
}

/** Tipos comerciales compatibles; si el nombre se repite en varios tipos logísticos, dice de cuál es cada uno. */
export function commercialTypeOptions(types: CatalogOption[], logisticTypes: CatalogOption[], allowed: unknown[]): CatalogOption[] {
    const options = allowed.length ? types.filter(t => allowed.includes(t.parentId)) : types;
    const name = (t: CatalogOption) => t.label.trim().toLocaleLowerCase('es');
    return options.map(t => options.filter(o => name(o) === name(t)).length > 1
        ? { ...t, label: `${t.label} — ${logisticTypes.find(l => l.id === t.parentId)?.label ?? 'otro tipo logístico'}` } : t);
}

export function suggestProductMapping(headers: string[], fields: ImportField[] = productImportFields): Record<string, number> {
    const mapping: Record<string, number> = {};
    for (const f of fields) {
        const indices = headers.map((h, i) => ({ h: normalizeHeader(h), i })).filter(v => f.aliases.includes(v.h));
        mapping[f.key] = indices.length === 1 ? indices[0]!.i : -1;
    }
    return mapping;
}

/** Text prices use Spanish separators; numeric Excel cells are formatted by the reader. */
export function parseProductPrice(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) return '0';
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,6})?$/.test(raw)) {
        throw new Error('Usa importes como 1.234,56, sin símbolo de moneda y con hasta seis decimales.');
    }
    const normalized = raw.replaceAll('.', '').replace(',', '.');
    if (Number(normalized) > 999999999.999999) throw new Error('El precio supera el máximo admitido.');
    return normalized;
}

export function buildProductImportRows(rows: SourceRow[], mapping: Record<string, number>, defaults: Record<string, unknown>, equivalences: Record<string, Record<string, unknown>>, attributes: (ImportField & { attribute: TechnicalAttribute })[] = []) {
    const familyColumn = mapping.familyId ?? -1;
    const preparedEquivalences = { ...equivalences, familyId: { ...equivalences.familyId } };
    // CREATE is a UI choice, never a database identifier.
    for (const [name, decision] of Object.entries(preparedEquivalences.familyId)) if (decision === 'CREATE') preparedEquivalences.familyId[name] = 0;
    const formattedRows = rows.map(row => {
        const values = [...row.values];
        for (const key of ['salePrice', 'purchasePrice']) {
            const index = mapping[key] ?? -1;
            const number = row.numbers?.[index];
            if (number !== undefined) values[index] = number.toLocaleString('es-ES', { useGrouping: false, maximumFractionDigits: 20 });
        }
        return { ...row, values };
    });
    const result = buildImportRows(formattedRows, mapping, defaults, preparedEquivalences, productImportFields);
    for (const [i, row] of result.entries()) {
        const family = familyColumn >= 0 ? (rows[i]?.values[familyColumn] ?? '').trim() : '';
        if (familyColumn >= 0 && equivalences.familyId?.[family] === 'CREATE') {
            if (family) row.data.familyName = family;
            else row.issues.push('Familia: no se puede crear una familia sin nombre.');
        }
        const technicalValues: Record<string, string> = {};
        for (const field of attributes) {
            const index = mapping[field.key] ?? -1;
            if (index < 0) continue;
            const source = rows[i]!;
            if (source.issues[index]) { row.issues.push(`${field.attribute.label}: ${source.issues[index]}`); continue; }
            try {
                const value = technicalAttributeValue(field.attribute, source.values[index] ?? '', source.numbers?.[index]);
                if (value) technicalValues[String(field.attribute.id)] = value;
            } catch (e) { row.issues.push(`${field.attribute.label}: ${(e as Error).message}`); }
        }
        if (attributes.length) row.data.technicalValues = technicalValues;
        for (const key of ['salePrice', 'purchasePrice']) {
            try { row.data[key] = parseProductPrice(row.data[key]); }
            catch (e) { row.issues.push(`${key === 'salePrice' ? 'Precio de venta' : 'Precio de compra'}: ${(e as Error).message}`); }
        }
    }
    return result;
}
