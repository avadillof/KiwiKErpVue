# CAD-IA-01 · Segunda entrega local

Abrir Informe.html sin conexión. BOM.xlsx contiene las jerarquías y el contraste filtrable. evidencia.json contiene las huellas SHA256 y los identificadores STEP. Los originales se conservan fuera del paquete.

Ejecutar en este directorio con las dependencias del frontal STANDARD instaladas (Node 24, jszip, xlsx y exceljs).

    node analizar.mjs "ruta al ZIP" "ruta a la plantilla REV05"
    node entrega.mjs

El primer programa verifica el ZIP y genera el Excel y el JSON. El segundo comprueba el caso de prueba y genera el informe y el paquete. Está especializado en esta entrega AP203 y en el formato de la plantilla. No abre ensamblajes nativos. Los identificadores son locales a este STEP. Los nombres acabados en .stp son nombres de producto que deben cotejarse con Buscar referencias. No hay conexión al ERP.

