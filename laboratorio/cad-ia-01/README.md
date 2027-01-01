# CAD-IA-01 · De SOLIDWORKS a la revisión de ingeniería de KiwiKERP

**Primera entrega para Ingeniería · Laboratorio local · STANDARD · Sin conexión al ERP**

**Decisión propuesta.** Empezar por una lista de materiales (BOM) con niveles y configuración, contrastada con el inventario de referencias y propiedades. Añadir STEP cuando se quiera revisar la forma. Para automatizar el origen, probar después un extractor instalado en el Windows de Ingeniería. Posponer la compra de un lector nativo de servidor hasta medirlo con la válvula y recibir una oferta que cubra el uso en la nube.

**Qué se puede revisar hoy.** Abrir [el informe navegable](salida/informe.html) y plegar los dos soportes cortos. En [el Excel de demostración](salida/CAD-IA-01-LAB.xlsx), filtrar por el tornillo LAB-M6 en Materiales. Aparece tres veces porque tiene tres padres distintos. Se necesitan **11 tornillos** para una unidad terminada, y cada soporte corto requiere **3**, incluso cuando se montan dos soportes. Una lista plana con el total 11 en la raíz y además con los tornillos de los soportes produciría una necesidad duplicada.

**Alcance comprobado.** No encontré modelos nativos de la válvula AG1NY202C400T16_RR en las entradas aportadas ni en los archivos versionados revisados. El bastidor es ficticio, está descrito por una exportación estructurada de prueba. Se ejecutan la extracción de ese intercambio, la transformación y el análisis en memoria. No se ha abierto un SLDASM, medido geometría, probado un SDK, usado una empresa real ni llamado a la API de la instalación. El laboratorio no incluye asistente de producción, IA remota, migraciones ni servicios persistentes.

## 1. Qué hay en STANDARD y qué conviene reutilizar

Lectura de los repositorios locales: Vue 5fd4fa58 y Java 5cd4617f. Las referencias son rutas desde sus respectivas raíces. Para una revisión posterior usar git log -1 y conservar las versiones del contrato junto a la propuesta.

| Pieza existente | Dónde está y para qué reutilizarla |
|---|---|
| Pantalla de Ingeniería | Front, src/views/Fabricacion/Dlg_ImportarIngenieria.vue, selección y análisis del libro, catálogos, revisión, filtros, incidencias, decisiones de conservar o revisar. La entrada de Productos de fabricación abre el diálogo. Punto futuro para «Proponer desde CAD». |
| Contrato y plantilla | Front, src/services/Fabricacion/engineeringImport.ts y engineeringTemplate.ts. engineeringSheets proporciona nombres, campos, etiquetas, ayudas y alias. readEngineeringWorkbook normaliza filas. La plantilla ExcelJS incluye ejemplos y desplegables. tests/engineering-import.test.mjs cubre regresiones. |
| Interfaz HTTP | Back, webservices/WebRestManufacturingImport.java, autorización mediante ImportAuthorizationService, ManufacturingImportService.Input e InputRow. GET /WebManufacturingImports/catalogs, POST /WebManufacturingImports/preview y POST /WebManufacturingImports/run. La primera revisión es de solo lectura. |
| Reglas sin persistencia | services/ManufacturingImportAnalysis.java, analyze, Row, Existing, Plan, Product, Uom, Center, Phase, SavedProcess, Revision, Operation, Bom, Line, Assignment, Route, NewBom y Link. Comprueba códigos, duplicados, unidades, dependencias, ciclos, revisiones y conflictos. ManufacturingImportAnalysisTest aporta ejemplos de catálogo. Este laboratorio llama al mismo método. |
| Carga y escritura | ManufacturingImportService.check, analyze, loadProducts, review, run y write. DTO de centro, fase y ManufacturingProcessDTO.RevisionDTO y OperationDTO. Emplea los métodos de importación de Fabricación y WebRestProducts.importProductBom. La ruta específica puede recibir el sufijo del artículo. |
| Catálogo | ProductProduct, ProductTechnicalClass, ProductTechnicalAttributeDTO, WebRestProducts, ProductImportService y ProductImportValidation. Buscar referencias exactas en la empresa, contrastar clase, características obligatorias, estrategia, permisos y unidad. El alta de productos tiene su propio circuito. Un pendiente de alta bloquea la simulación integrada hasta resolverlo. |
| Estructura | ManufacturingBomRules y ManufacturingBomValidation; ManufacturingItemPolicy; ManufacturingProcess, ManufacturingProcessRevision, ManufacturingProcessOperation, ManufacturingWorkCenter, ManufacturingPhase y sus repositorios. Conservar identidad de lista y revisión, preferencia, vigencia y estado. Un fantasma puede agrupar componentes válidos sin ruta ni stock propios. |
| Ruta, operaciones y suministros | ManufacturingProcessOrder, ManufacturingRoutePlanner, ManufacturingOrderMaterials.plan, ManufacturingMaterialNeeds y ManufacturingMaterialCoverage. Distinguir dependencia técnica, necesidad de componente y disponibilidad. La cantidad por operación y los campos de poner a disposición y consumir requieren el modelo de la orden y de la lista, fuera de las seis hojas. |
| Ejecución existente | WebRestManufacturingOrders y WebRestManufacturingWorkOrders; ManufacturingRelease.startBlock, ManufacturingStock, WebRestWarehouse, WebRestManufacturingGenealogy. Las ramas físicas pueden originar necesidades y OF hijas según política y cobertura. Una reserva compromete saldo, una preparación acerca material, el consumo registra salida y la recepción del fabricado registra entrada. El CAD no ejecuta ninguno de estos actos. No volver a explotar una rama ya aprovisionada para emitir otra orden. |
| Calidad, series y certificados | QualityOrderControls.freeze, gate, closing, record; QualityInspectionService, CertificateHolds.reserveProblem, SerialCertificates y WebRestQualityControls. En Vue, Pn_CalidadFase.vue, Dlg_GenealogiaSerie.vue y genealogyApi.ts. Reutilizar reglas de control, retenciones, lotes y series. Una especificación es un requisito, no un certificado recibido ni una inspección superada. No basarse solo en las antiguas casillas de producto. |

**Límite decisivo.** La ficha de artículos existe antes de la importación de ingeniería. El lector no crea referencias desconocidas. Si un mismo código coincide con dos artículos, se bloquea. Un documento o configuración tampoco autoriza sustituir un artículo. Una pieza comprada puede aparecer solo en Materiales. Diferenciar conjunto físico, fantasma, suministro y almacenamiento en decisiones independientes.

## 2. Contrato verificado

[Diccionario generado de todas las columnas](salida/contrato.md) · [Entrada JSON de ejemplo](salida/preview.json) · [Decisiones y procedencia](salida/procedencia.json).

La pantalla admite .xls y .xlsx hasta 10 MiB. El lector y el servicio limitan a 20.000 filas de datos en total. Cabeceras en la primera fila, texto para códigos, revisiones y dependencias; números Excel para cantidades y minutos. El lector toma hasta 200 columnas de la cabecera, admite alias, rechaza cabeceras reconocidas duplicadas y avisa sobre números ambiguos. Las hojas de ayuda de la plantilla no son datos. No usar columnas inventadas para controles o atributos, pues el lector puede ignorarlas.

| Hoja | Qué se ha probado | Regla del contrato |
|---|---|---|
| Centros | 1 banco ficticio | Código y descripción. Tipo y capacidad exigibles para el alta. |
| Fases | 2 fases | Código y descripción. Centro existente o de la propuesta. Categoría activa o la elegida en el diálogo. |
| Procesos | 1 proceso de montaje | Código, descripción, artículo asociado, revisión y notas. Una ruta por artículo si se comparte el código de origen. |
| Operaciones | 2 operaciones | Preparación por orden y ejecución por pieza. Secuencia 10 de inicio y 20 tras 10. Dependencias múltiples con punto y coma. Alternativamente prioridad de origen completa, sin secuencias: el analizador genera la cadena; un empate exige decisión. Esperas obligatorias y operaciones sin tiempo llevan su propio tratamiento. |
| Materiales | 3 listas y 7 líneas | Una línea por componente directo y padre, cantidad por unidad del padre, nombre exacto de unidad y revisión de lista. Cantidades hasta 6 decimales; tiempos hasta 4. Colapsar solo equivalencias confirmadas. |
| Vinculaciones | 3 filas | Una por artículo, revisión de ruta si se indica proceso. Clase y estrategia opcionales pueden tocar el maestro. Dos filas del ejemplo solo indican lista. |

La propuesta se prepara con filename, sheets, phaseCategory, keep y revise. Cada hoja contiene filas con row, data de cadenas e issues. El primer fingerprint se deja sin valor. El informe devuelve estados CREATE, REUSE, CONFLICT, ERROR, UPDATE, SKIP, ERROR o SKIP, mensajes, cambios, blocked, nothingToCreate, fingerprint y created. Las decisiones de conservar o corregir una revisión son explícitas por hoja y fila. La respuesta ante cambio de revisión es HTTP 409 y una revisión actualizada. El JSON del laboratorio muestra el contrato, no una aprobación.

Se necesitan permisos de productos fabricables, listas, fases y centros. Si se propone clasificar o cambiar la estrategia también se exige edición de artículos. El servicio carga el contexto, agrupa, detecta referencias inválidas y compara revisiones. Para grabar, vuelve a analizar bajo transacción y exclusión mutua con la importación de artículos. Una revisión igual se reutiliza; diferencias requieren resolver el conflicto o solicitar otra revisión por el mecanismo admitido, sin sobrescribir la vigente. En una ruta corregida hay que contrastar qué ocurre con el consumo por secuencia. No publicar desde el asistente.

**Por qué no llamar a /run desde CAD.** El servicio actual puede escribir centros y fases, modificar clase, estrategia y marca de fabricación, y crear relaciones de preferencia además de borradores. Para prometer «solo borrador», conservar toda la propuesta en un expediente privado hasta aprobación. En una fase posterior extraer del servicio compartido una escritura restringida, con la misma validación y una lista de efectos permitidos. Admitir exclusivamente revisiones en borrador de rutas y listas de maestros ya existentes. Retener altas de artículos, cambios de maestros, centros, fases, vínculos y preferencias como solicitudes separadas. Si falta uno, bloquear. Si el agregado actual exige crear un proceso nuevo con efectos visibles, mantenerlo en el expediente hasta disponer de una operación segura. No modificar el flujo Excel de quienes ya lo usan.

## 3. Laboratorio reproducible

Se ejecuta desde la raíz del Front con Node 24, las dependencias ya instaladas del proyecto y, para el contraste Java, JDK 17 y el Back compilado localmente (target/classes). No instala paquetes ni usa red. Las entradas son texto preparado para el laboratorio, no una BOM plana ni un ZIP de Pack and Go. Solo usar datos de prueba. El lanzador Java genera recursos de compilación en una carpeta temporal, compila el analizador y la regla de listas del checkout, utiliza las dependencias compiladas del Back y borra la carpeta al terminar. No arranca Spring.

~~~powershell
$lab = 'laboratorio/cad-ia-01'
node "$lab/laboratorio.mjs"
$env:JAVA_HOME = 'C:/Program Files/Java/jdk-17'
node "$lab/validar-java.mjs" 'RUTA_LOCAL_AL_BACK'
node "$lab/informe.mjs"
node --test "$lab/pruebas.mjs" tests/engineering-import.test.mjs
~~~

El último comando de uso individual, **node laboratorio/cad-ia-01/laboratorio.mjs RUTA_CARPETA_EXPORTADA**, solo obtiene ensamblaje.json en una carpeta temporal separada. No usa el mapeo de demostración. Si faltan archivos o hay ambigüedades, devuelve incidencias y código 2. Errores estructurales graves detienen la lectura. Retirar manualmente la salida temporal tras revisar. Evitar material sensible hasta implantar el entorno aislado.

### Entrada de intercambio v1

- [estructura.tsv](ejemplo/estructura.tsv), UTF-8 y tabuladores, sin celdas multilinea: identificador único por ocurrencia o grupo de hermanos idénticos, identificador del padre (vacío solo en la raíz), fichero lógico, configuración referenciada, entero positivo **local**, estado included, excluded o suppressed. Una raíz con cantidad 1. No mezclar filas agrupadas y ocurrencias individuales que representen las mismas unidades. Los ID identifican este paquete y no están garantizados entre revisiones.
- [propiedades.json](ejemplo/propiedades.json), una entrada por fichero y configuración. Referencia, descripción, revisión, material, propiedades originales, longitudes, masa y volumen con unidad si se conocen. Los atributos sin fuente permanecen ausentes. No sustituir el volumen de la geometría por consumo de materia prima. 
- [inventario.json](ejemplo/inventario.json), nombres relativos lógicos del paquete ficticio. Se comprueba la coincidencia entre ocurrencias declaradas e inventario, incluso si se repiten. No se verifica ningún binario ni se adivinan referencias omitidas de ambos archivos. El laboratorio admite nombres simples y únicos sin directorios. Los nombres restringidos son identificadores, no rutas que se abran. Un exportador real preservará el identificador de documento y la ruta relativa originales en un manifiesto con alias únicos.
- [ingenieria.json](ejemplo/ingenieria.json) es una decisión ficticia separada. Incluye seis equivalencias con códigos LAB, unidad, revisiones, centro, fases y tiempos definidos por una persona para el ejemplo. No proceden de una inferencia de geometría. No asigna clase, estrategia ni revisiones reales a la válvula.

### Qué prueba el ejemplo

Una definición se distingue por documento y configuración. Cada ocurrencia mantiene su identificador, padre, estado, fila y propiedades de origen. Las cantidades de una misma rama se agregan por componente. Para cada repetición de la misma definición se compara la composición unitaria. Una discrepancia bloquea el Excel. La cantidad global se calcula sumando los productos de cantidades de cada camino activo. La raíz y los subconjuntos se pueden consultar en los totales; **no sumar todos los niveles para comprar**.

- Dos soportes cortos y uno largo en el bastidor. El perfil de 100 aparece dos veces y el de 200 una. Una guía excluida y una ocurrencia suprimida quedan en el árbol con aportación cero. Una exclusión aquí elimina la rama porque así lo dice la muestra normalizada. Un hijo promovido requiere una regla explícita en el adaptador real.
- La lista del corto lleva 2 + 1 tornillos en una ocurrencia y 3 en la otra. Se emite una sola línea de 3 por soporte. La del largo lleva 4 y la raíz 1. Total físico de tornillos del diseño: **2 × 3 + 4 + 1 = 11**. No representa una compra neta ni una reserva.
- El laboratorio hace una prueba de integridad del libro de seis hojas: escribe, reabre y compara campo a campo con el lector real. El analizador Java recibe los datos leídos y un catálogo en memoria con artículos LAB, unidad y categoría ficticias. Detecta el componente compartido. Al retirar LAB-M6, bloquea. No es una llamada HTTP ni una prueba sobre el catálogo real.
- [Resultados Java](salida/analisis-java.txt) y [pruebas locales](salida/pruebas.txt). Se cubren ciclos, padres incorrectos, duplicados, estados excluidos, cantidades por nivel, referencias ausentes, configuraciones, propiedades, ramas inconsistentes, fórmulas y lectura del Excel. No se ha probado una API nativa, una base de datos real, PDM ni extracción geométrica. No ejecutar el libro en una empresa real.

### Archivos de esta entrega

[Arquitectura, comparativa y fuentes](ARQUITECTURA.md) · [Asistente y pruebas de aceptación](ASISTENTE.md) · [Pedido de datos para Ingeniería](ENTREGA-SOLIDWORKS.md) · [Árbol con cantidades](salida/ensamblaje.json) · [Resultado navegable](salida/informe.html) · [Libro de ejemplo](salida/CAD-IA-01-LAB.xlsx).

[Índice de archivos y métodos concretos](INVENTARIO.md)

## Referencia rápida de auditoría

Identificador de prueba pendiente: AG1NY202C400T16_RR. El laboratorio contiene datos ficticios. El dato de origen CAD_EXPORT identifica el adaptador de texto empleado, no un acceso al formato nativo. La fuente del ejemplo es sintética. Las huellas del árbol corresponden al texto decodificado y a la serialización JSON de propiedades e inventario, no son hashes de piezas reales.

En este checkout el cuerpo completo se compone de **filename, sheets, phaseCategory, keep, revise, fingerprint**. La fila tiene **row, data, issues**. El marcador de inicio del servidor es **INICIO**. Las seis hojas reconocidas son **Centros, Fases, Procesos, Operaciones, Materiales, Vinculaciones**. El resto de datos del ejemplo se conservan en el árbol y en procedencia.

Se analizaron 16 filas. Se han usado datos de Ingeniería de ejemplo para centros, fases, ruta, tiempos, vínculos y revisiones. Las clases y estrategias de los artículos de prueba se asumen existentes en la simulación. El catálogo no se guarda. No se ha comprobado el acceso HTTP, la transacción de escritura ni la publicación.

Para regenerar este documento navegable, ejecutar node laboratorio/cad-ia-01/dossier.mjs después de las pruebas, desde la raíz de Vue. El ZIP se descomprime con su directorio laboratorio/cad-ia-01 en esa raíz. Incluye los resultados ya calculados y requiere el checkout de Vue y sus dependencias para repetir la lectura.
