# Índice de código revisado en STANDARD

Rutas relativas a cada repositorio. Generado a partir de archivos versionados y declaraciones de las clases, sin sesión de empresa.

## Vue

| Archivo | Símbolo o referencia |
|---|---|
| src/services/Fabricacion/engineeringImport.ts | 9 export type InputRow =  · 10 export type ReviewStatus = "CREATE" / "UPDATE" / "REUSE" / "CONFLICT · 16 export type EngineeringReview =  · 17 export type ReadResult =  · 19 export const MAX_ROWS = 20000; · 23 export const engineeringSheets: SheetDefinition[] = [ · 101 export function readEngineeringWorkbook |
| src/services/Fabricacion/engineeringTemplate.ts | 300 export function buildEngineeringTemplate |
| src/services/Fabricacion/genealogyApi.ts | Vista o prueba de referencia |
| src/views/Fabricacion/Dlg_GenealogiaSerie.vue | Vista o prueba de referencia |
| src/views/Fabricacion/Dlg_ImportarIngenieria.vue | 180 const post = async  · 200 async function startReview · 234 void guard |
| src/views/Fabricacion/Frm_ProcesosFabricacion.vue | Vista o prueba de referencia |
| src/views/Fabricacion/Pn_CalidadFase.vue | Vista o prueba de referencia |
| src/views/Frm_Products/Frm_Product.vue | Vista o prueba de referencia |
| tests/engineering-import.test.mjs | Vista o prueba de referencia |

## Java

| Archivo | Funciones o tipos que conviene contrastar |
|---|---|
| src/main/java/com/freelandsite/api/webservices/WebRestManufacturingImport.java | catalogs (37), preview (38), run (39) |
| src/main/java/com/freelandsite/api/services/ManufacturingImportService.java | catalogs (63), classifies (73), preview (83), run (98), check (121), analyze (143), load (168), write (323), writeRoute (370), review (406) |
| src/main/java/com/freelandsite/api/services/ManufacturingImportAnalysis.java | analyze (211), analyze (216), operations (470), routes (670), materials (950), links (1103) |
| src/test/java/com/freelandsite/api/services/ManufacturingImportAnalysisTest.java | ManufacturingImportAnalysisTest |
| src/main/java/com/freelandsite/api/dtos/ManufacturingProcessDTO.java | ManufacturingProcessDTO |
| src/main/java/com/freelandsite/api/webservices/WebRestProducts.java | importProductBom (2319) |
| src/main/java/com/freelandsite/api/jpa/ProductProduct.java | ProductProduct |
| src/main/java/com/freelandsite/api/jpa/ProductTechnicalClass.java | ProductTechnicalClass |
| src/main/java/com/freelandsite/api/dtos/ProductTechnicalAttributeDTO.java | ProductTechnicalAttributeDTO |
| src/main/java/com/freelandsite/api/services/ProductImportService.java | ProductImportService |
| src/main/java/com/freelandsite/api/services/ProductImportValidation.java | ProductImportValidation |
| src/main/java/com/freelandsite/api/services/ManufacturingBomRules.java | ManufacturingBomRules |
| src/main/java/com/freelandsite/api/services/ManufacturingBomValidation.java | issues (99), load (107) |
| src/main/java/com/freelandsite/api/services/ManufacturingItemPolicy.java | ManufacturingItemPolicy |
| src/main/java/com/freelandsite/api/jpa/ManufacturingProcess.java | ManufacturingProcess |
| src/main/java/com/freelandsite/api/jpa/ManufacturingProcessRevision.java | ManufacturingProcessRevision |
| src/main/java/com/freelandsite/api/jpa/ManufacturingProcessOperation.java | ManufacturingProcessOperation |
| src/main/java/com/freelandsite/api/jpa/ManufacturingWorkCenter.java | ManufacturingWorkCenter |
| src/main/java/com/freelandsite/api/jpa/ManufacturingPhase.java | ManufacturingPhase |
| src/main/java/com/freelandsite/api/services/ManufacturingProcessOrder.java | ManufacturingProcessOrder |
| src/main/java/com/freelandsite/api/services/ManufacturingRoutePlanner.java | ManufacturingRoutePlanner |
| src/main/java/com/freelandsite/api/services/ManufacturingOrderMaterials.java | plan (77) |
| src/main/java/com/freelandsite/api/services/ManufacturingMaterialNeeds.java | expand (88) |
| src/main/java/com/freelandsite/api/services/ManufacturingMaterialCoverage.java | ManufacturingMaterialCoverage |
| src/main/java/com/freelandsite/api/webservices/WebRestManufacturingOrders.java | WebRestManufacturingOrders |
| src/main/java/com/freelandsite/api/webservices/WebRestManufacturingWorkOrders.java | WebRestManufacturingWorkOrders |
| src/main/java/com/freelandsite/api/services/ManufacturingRelease.java | startBlock (170) |
| src/main/java/com/freelandsite/api/services/ManufacturingStock.java | reservedForOrder (66), usable (78) |
| src/main/java/com/freelandsite/api/webservices/WebRestWarehouse.java | WebRestWarehouse |
| src/main/java/com/freelandsite/api/webservices/WebRestManufacturingGenealogy.java | WebRestManufacturingGenealogy |
| src/main/java/com/freelandsite/api/services/QualityOrderControls.java | freeze (73), gate (164), closing (169), record (621), record (683), write (723), review (1167) |
| src/main/java/com/freelandsite/api/services/QualityInspectionService.java | QualityInspectionService |
| src/main/java/com/freelandsite/api/services/CertificateHolds.java | explain (324), usable (465), reserveProblem (565) |
| src/main/java/com/freelandsite/api/webservices/WebRestQualityControls.java | WebRestQualityControls |
