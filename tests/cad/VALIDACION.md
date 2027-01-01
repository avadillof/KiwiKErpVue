# CAD-IA-04 · Guía de pruebas en STANDARD

## Habilitar exclusivamente en una instalación de pruebas

1. Compilar la API y el Front de STANDARD correspondientes. La propiedad de Spring `kiwik.cad.enabled` vale `false` en ausencia de configuración. Solo en una instancia autorizada de pruebas, configurar `kiwik.cad.enabled=true`. La empresa se determina por la instancia y su origen de datos. No hay un parámetro de empresa en los servicios.
2. En la empresa de pruebas habilitar Fabricación. Se necesita sesión ERP de usuario activo, permisos MANUFACTURING_ACCESS, MANUFACTURING_PRODUCTS, MANUFACTURING_BOM y el control de sesión del portal. Verificar tanto la tarjeta como la entrada directa por /fabricacion/asistente-cad.
3. En Front usar las dependencias del lockfile y el destino habitual del ERP. Servir la carpeta cad-engine incluida en la compilación, con WASM como application/wasm y los dos avisos de licencia. Los workers, la biblioteca y las mallas se procesan en el origen del ERP.
4. Revisar en red que el asistente solo emite GET /WebManufacturingCad/access y GET /WebManufacturingCad/catalog. Las páginas de catálogo son de 100 productos con un máximo de 100 páginas. La lectura queda incompleta si cambia el total, faltan páginas o se supera el límite. Revisiones de artículo y de BOM son datos diferentes.
5. Con un usuario sin permiso, módulo inactivo, cuenta de caja o sesión inválida, comprobar que no se obtiene el catálogo. Cerrar sesión y entrar con otro usuario o empresa. Comprobar que no aparecen expedientes ni decisiones del usuario anterior. Desactivar la propiedad al terminar las pruebas.

## Alcance del expediente

Los ficheros, el catálogo y las decisiones residen en memoria. Al salir de la vista, cambiar la identidad o perder el acceso se cierra el expediente. El JSON de propuesta descargado expresamente queda bajo custodia del usuario. No contiene archivos binarios y no se envía al ERP. No hay rutas de escritura, cálculo de stock ni IA de recursos.

El inventario reconoce los nativos sin resolver sus referencias propietarias. STEP con estructura es la fuente navegable. Los grupos pueden editarse para la propuesta. La identificación del actuador AUMA como compra es una sugerencia de suministro distinta del enlace a un producto.

## Reproducción local

- `node --test tests/cad/consulta-cad.test.mjs` comprueba cantidades, conciliación y validación de paquetes.
- `node tests/cad/expediente-203.mjs` necesita Chrome, Playwright accesible al proyecto o indicado en PW_PATH, CAD_ZIP (ruta absoluta del paquete 203) y TEST_CATALOG (ruta a la exportación de contraste autorizada de 249 fichas). No incluir estos ficheros en Git. La prueba arranca Vite solo en loopback, sustituye el transporte HTTP, bloquea conexiones externas y comprueba acceso desactivado, rechazo de ZIP inválido, inventario, visor, catálogo, reversión del AUMA y cierre de sesión.
- Valores de referencia: 15 documentos, 2 montajes. AUMA 10/10 mallas. Válvula 220/229 vinculadas, 9 por comprobar y 6 posiciones sin geometría confirmada. 86 definiciones con raíz, 53 exactas, 14 candidatas, 5 conflictos, 14 pendientes. 218 unidades terminales con compra y 225 al desglosar.
- Back: ejecutar ManufacturingCadTest, ServicePolicyTest y ServicePolicyCoverageTest. Las pruebas de navegador con transporte simulado no verifican el esquema SQL ni los permisos de una sesión real. Para aceptar el uso en la empresa, contrastar las mismas referencias en el ERP de pruebas y revisar cualquier cambio de catálogo, vigencia o variante.
