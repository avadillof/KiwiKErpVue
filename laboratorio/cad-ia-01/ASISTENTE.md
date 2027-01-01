# Propuesta para el asistente de ingeniería · Revisión antes de desarrollar

## Qué verá el ingeniero

Cabecera con objetivo, referencia, revisión, configuración, empresa activa y estado de validación. A la izquierda, árbol CAD por ocurrencia. En el centro, lista por padre, alternando entre unidad y total. A la derecha, evidencia y decisión de la línea elegida. Una banda persistente muestra bloqueos, conflictos y decisiones pendientes. Se puede guardar el expediente sin consolidar información en producción. Ningún vacío se convierte en cero, «No» o compra por defecto.

Cada dato muestra una fuente en texto y un enlace al origen:

| Origen | Ejemplo | Uso permitido |
|---|---|---|
| CAD | Cantidad 2 en A1.2 y 1 en A1.3, misma pieza y configuración | Ver las filas y el cálculo de las 3 unidades. La información original permanece visible. |
| ERP | Artículo con código exacto, unidad y revisión | Consultar la ficha y su vigencia en la empresa activa. |
| IA | Ruta parecida a una ya revisada | Propuesta con motivo, evidencia y alternativas. No cambia el catálogo ni rellena cantidades. |
| Ingeniería | Aprobación de la correspondencia, del suministro o de un método | Identidad, fecha, justificación, alcance y revisión firmada. |
| Pendiente | Material sin especificación o tiempo desconocido | Solicitar evidencia o responsable. Bloquea la parte afectada si es necesaria. |

Un dato calculado hereda el origen de sus entradas y conserva la fórmula. El modelo no obtiene confianza de una similitud de nombre. Se ofrece «No hay información suficiente» y se puede rechazar cada propuesta individualmente.

## Diez pasos del flujo

1. **Objetivo.** Nombrar la pieza, variante, cantidad de contraste y uso. Seleccionar paquete de la empresa y verificar permiso. Identificar revisión del CAD y configuración raíz. Cargar solo lo autorizado.
2. **Contenido.** Presentar árbol, pieza, subensamblaje, ocurrencias locales, cantidad acumulada y variantes. Mostrar estados, fotos de revisión o STEP si existen. Identificar referencias idénticas con ramas distintas.
3. **Diagnóstico.** Enlazar cada problema con documento, configuración y fila. Revisar faltantes, unidades, archivos corruptos y conflictos de BOM frente al árbol. No completar por similitud ni seguir referencias fuera del paquete. Exigir resolución o exclusión razonada para cada incidencia.
4. **Equivalencias.** Comparar referencia, revisión, clase, características y unidad en el catálogo de la empresa. Mostrar candidatos y diferencias, fabricante, fuente y revisión. Registrar elección o propuesta de alta de artículo por el importador actual de productos. Sin creación silenciosa ni duplicación por ocurrencia. Dos configuraciones iguales en código requieren confirmar que son intercambiables o dar códigos distintos.
5. **Lista industrial.** Mostrar árbol de diseño y estructura de fabricación lado a lado. Resolver compra, propia, externa, mixta y fantasma según los maestros. Un subconjunto comprado puede conservar hijos en la vista CAD y cerrarse como hoja de suministro. Confirmar si explotar cada lista, qué revisión, mermas y unidades. El fantasma se expande conservando la procedencia. No se asigna ruta a un fantasma. Los perfiles de 100 y 200 mm son piezas del ejemplo. Convertirlos en necesidad de barra por metros exige una decisión de corte, unidad, rendimiento, merma y redondeo.
6. **Rutas.** Buscar primero rutas existentes por familia y operaciones aprobadas; presentar código y revisión y por qué son comparables. Si la empresa permite un modelo local, sugerir únicamente fases existentes o pedir alta separada. Mostrar bifurcaciones y uniones AND. No forzar secuencias por orden de aparición CAD ni crear una operación «Montaje» por el mero hecho de tener hijos. Mostrar los centros y recursos elegibles. La planificación posterior decide personas, máquinas concretas y turnos.
7. **Requisitos.** Separar por orden, unidad y espera. Mostrar evidencia de tiempos, condiciones de subcontratación, disponibilidad completa o por operación, fase de preparación y consumo, dependencias de OF hijas, lote, serie, certificado, ensayo, muestra y criterio de aceptación. Mantener el valor de la empresa salvo decisión explícita. Derivar lo que no cabe en Excel a la ficha especializada en borrador. Nunca indicar calidad conforme a partir de un archivo.
8. **Validación.** Ejecutar el mismo análisis de Ingeniería con catálogos y permisos actuales. Añadir comprobaciones de correspondencia e integridad CAD antes de hacerlo. Abrir la fase o el componente causante y volver a revisar después de corregir. Un valor desconocido no se sustituye por una fase de duración cero. Los consumos por fase requieren validar la ruta efectiva y las fases opcionales omitidas.
9. **Impacto.** Antes y después de artículos, listas, rutas, dependencias, centros, atribuciones y cambios sobre maestros. Mostrar lo que se reutiliza, lo que se propone, lo omitido y lo pendiente. Si los materiales se repiten en varios niveles, justificar si son ocurrencias reales. Mostrar las repercusiones de nuevas revisiones por separado de lo que se escribirá ahora.
10. **Decisión.** Un responsable autorizado confirma el conjunto identificado. Revalidar empresa, permisos, artículos, revisiones y huella. Restringir la transacción a borradores. Repetir la aprobación devuelve el mismo expediente. Ante un conflicto, retirar la aprobación y mostrar el cambio. Publicar, crear órdenes, compras y movimientos de almacén quedan fuera.

## Plan de implementación por entregas y pruebas de aceptación

| Etapa | Entrega concreta | Criterio para pasar |
|---|---|---|
| 0. Laboratorio actual | Extractor TSV, JSON, Excel y análisis Java en memoria. | Seis hojas leídas sin diferencias, 11 tornillos, 3 listas y rechazo por catálogo incompleto. Casos de ciclos, ausencia de referencia, configuración duplicada y archivo excluido. |
| 1. Válvula de referencia | Adaptador al Excel real con niveles y propiedades. Sin CAD nativo en la nube. | Contrastar manualmente cada relación activa, configuración y cantidad con la BOM aprobada. Explicar el 100 % de las diferencias. Cada referencia perdida apunta a su padre. Bloquear al quitar una pieza o alterar una cantidad. Una lista plana debe pedir estructura. |
| 2. Captura local | Probar Document Manager y, si procede, API completa en Windows. Conservar configuración, supresión, propiedades y evidencia. | Comparar el mismo paquete con la BOM de referencia. Probar dos versiones y variantes, fichero más nuevo que la clave, pieza virtual, suprimida y externa ausente. Detener sin resolver rutas ajenas. Cronometrar y medir memoria. |
| 3. Exploración de solo lectura | Diálogo de árbol y diferencias, mapeo de catálogo, consumo de preview en empresa de laboratorio sin permisos de escritura. | Cero cambios en maestros, revisiones y existencias. Una referencia desconocida o ambigua bloquea. Repetir tras modificar un vínculo renueva el resultado. Rechazar otro usuario o empresa sin permiso. |
| 4. Propuesta asistida | Biblioteca interna de rutas, sugerencias por evidencia y revisión de tiempos, centros, dependencias y calidad. | Muestra cómo se llegó a cada valor. La ausencia de tiempo o tolerancia se conserva. Rechazar un código inexistente, una instrucción oculta en una propiedad y una dependencia circular. El ejemplo funciona igualmente con IA apagada. |
| 5. Borrador restringido | Implementar el guardado con lista positiva de efectos, auditoría y revisión humana. | Prueba transaccional aislada: nueva lista y ruta permanecen en borrador. Provocar un fallo en la segunda escritura y verificar reversión total. Repetir la petición en paralelo y comprobar idempotencia. Confirmar que no cambian estrategia, clases, fase maestra, centros, ruta preferida, stock, pedidos ni órdenes existentes. |
| 6. Opcional | Vista 3D local STEP y evaluación SDK nativo Linux. | Contar conjuntos a partir de dos fuentes. Señalar referencias sin correspondencia y modelos aplanados. Validar escala y masa frente al dato del diseñador con tolerancia acordada. Ensayar ficheros dañados, agotamiento, cancelación, borrado y separación entre empresas. Aceptar SDK solo tras prueba de versión y contrato por escrito. |

### Qué comparar en la válvula

Una fila por discrepancia con identificador de ruta CAD, referencia y revisión CAD, código ERP, revisión de lista y ruta, cantidad local y unidad, cálculo acumulado, valor ERP, diferencia y decisión. Etiquetas: coincide, falta en CAD, falta en ERP, cantidad, variante, exclusión, pieza comprada con detalle interno, fantasma lógico, materia prima tecnológica o dato pendiente. Identificar cuál es un error y cuál es una decisión industrial documentada. No forzar igualdad literal entre el árbol de diseño y la lista de fabricación.

Ensayar también una unidad de un subconjunto fabricado ya reservada para otra orden, otra disponible, y otra faltante. El analizador de diseño muestra la estructura nominal. El cálculo de cobertura ya existente determina la necesidad neta a su debido tiempo. Para probar dependencias, un padre que precisa dos hijos distintos en la misma fase espera a ambos cuando falta suministro. La disponibilidad completa exige la cobertura desde el inicio aunque la entrega sea posterior. Por operación se exige en el punto configurado. No simular consumos ni cerrar órdenes para probar la importación.

**Revisión a cargo de Ingeniería.** Aprobar el formato de intercambio, el criterio de cantidades, la política de referencias ausentes y la separación de borradores. Decidir qué campos de calidad y seguridad ya están cerrados con Claude antes de conectar esos contratos. El primer hito sin el que no avanzaría es una BOM contrastada por Ingeniería y un informe de referencias que permita certificar la cobertura del ensamblaje.
