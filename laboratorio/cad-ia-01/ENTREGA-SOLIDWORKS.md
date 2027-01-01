# Para la oficina técnica · Primera prueba de la válvula AG1NY202C400T16_RR

Por favor, acordad primero el canal privado de entrega, la empresa de pruebas y quién tiene permiso para ver el diseño. Indicad si los archivos deben permanecer en el Windows de Ingeniería. **Podemos empezar con datos exportados sin transferir la geometría ni los nativos.** La primera comparación será de solo lectura y sobre una copia aislada.

## Paquete mínimo para hacer la comparación

1. **Ficha del caso.** Código de la válvula, revisión de diseño y fecha, versión y Service Pack de SOLIDWORKS, unidad del diseño, fichero raíz y nombre exacto de la configuración aprobada. Identificar la BOM que manda (ensamblaje, plano o PDM), su revisión y cómo trata los hijos promovidos, ocultos y componentes de biblioteca. Si existe otra configuración útil, enviar su propia BOM y propiedades en otra carpeta.
2. **Lista con niveles.** Excel de SOLIDWORKS con todos los niveles y numeración detallada, por ejemplo 1, 1.1, 1.2, 2. Aportar identificador de posición y padre o el nivel y orden originales, nombre de documento, configuración referenciada, número de pieza, descripción, revisión, cantidad, unidad y estado. Indicar si cada cantidad es local o global. Si la lista solo tiene totales, enviar también captura del árbol expandido y exportación del árbol. No sumar versiones de una misma lista.
3. **Referencias e inventario.** Informe «Buscar referencias» o listado de dependencias del archivo raíz, incluidas las externas, suprimidas y virtuales. Indicar las ausentes y la versión de las procedentes de PDM/Toolbox. Entregar un listado de los archivos que se han incluido realmente, con rutas relativas y, si se puede, tamaño y SHA-256. No enviar credenciales, ubicaciones de red ni accesos a bibliotecas. El listado de un directorio por sí solo no permite descubrir qué faltaría si la exportación ya lo omitió.
4. **Propiedades.** Excel o CSV por documento y configuración con código ERP si existe, referencia original, descripción, material exacto, tratamiento, acabado, revisión, clase, características, unidades, dimensiones, masa y volumen disponibles. Diferenciar propiedad general y específica de configuración, valor guardado y evaluado, fecha de reconstrucción, propiedades anuladas y unidad. Un dato desconocido queda vacío. Para conjuntos soldados, incluir lista de cortes con perfil, sección, longitud, cantidad y ángulo si corresponde.
5. **Patrón de contraste.** Desde una empresa ficticia o copia de pruebas autorizada y anonimizada, exportar la lista por niveles y revisiones ya modeladas, la ruta efectiva, códigos de artículo y unidades, estrategias, fantasmas, fases, precedencias, centros y requisitos de calidad. Si se conserva, facilitar el Excel de seis hojas que se utilizó originalmente y los cambios revisados después. No hace falta una copia de la base ni acceso a una empresa real.

## Para geometría o lectura nativa cuando se autorice

- STEP AP242 o AP214 de la misma revisión/configuración, con escala y estructura de subconjuntos, si se desea representación geométrica. Preferiblemente un solo archivo. Si hay enlaces, adjuntar también los STEP referenciados. Si es posible acompañar con una imagen o PDF de la vista expandida para cotejar posiciones. No enviar los diseños a conversores web.
- **Pack and Go en ZIP** del SLDASM raíz y sus SLDASM y SLDPRT referenciados, conservando las carpetas. Incluir piezas de biblioteca permitidas, perfiles, archivos vinculados necesarios, referencias externas, configuraciones y componentes suprimidos relevantes para la prueba. Declarar los que no puedan entregarse. Los componentes virtuales pueden estar embebidos; indicar su padre. Evitar cambiar nombres. Si se renombran, adjuntar la tabla original → nuevo nombre. Resolver y reconstruir previamente cada configuración en el puesto autorizado y guardar una copia aprobada.
- Planos PDF acotados, especificaciones y planes de inspección de la revisión elegida cuando se necesiten tolerancias, controles, certificados o materiales que no consten en propiedades. Dibujos SLDDrw opcionales para un ensayo posterior con autorización. No incluir ejecutables, macros, paquetes de instalación ni claves de licencia.

## Qué hacer si solo podéis mandar una parte

| Disponible | Qué se puede comprobar |
|---|---|
| Excel con niveles y propiedades | Mapear referencias y listas si se puede distinguir la cantidad directa de la acumulada. Marcar cobertura de archivos como no verificada sin inventario independiente. |
| Solo lista plana | Totales y códigos. Queda pendiente quién es el padre. |
| Solo STEP | En una segunda prueba, inspección de forma y posible jerarquía. Quedan pendientes estados CAD y BOM aprobada. |
| Solo SLDASM | Inventario pendiente de extracción local. Sin confirmar las referencias, no se acepta para preparar una lista. |
| Nativos completos sin BOM | Ensayar el agente o SDK autorizado y solicitar una BOM de referencia para validar cantidades. |

**La oficina técnica puede facilitar su Excel original.** El adaptador de este laboratorio requiere un TSV normalizado con propiedades e inventario adjuntos. Los tres archivos de ejemplo del directorio ejemplo muestran el contrato, no se presupone que una exportación estándar de SOLIDWORKS entregue esos nombres ni esos campos. El primer trabajo con la válvula será mapear una exportación concreta y revisar las discrepancias con su diseñador.

## Control de entrega

- [ ] Identificador de paquete, autorización del propietario, ingeniería responsable y revisión congelada.
- [ ] Raíz y configuración, alcance aprobado, BOM multinivel, unidades y reglas de exclusión.
- [ ] Archivos referenciados comprobados, conflictos y elementos no entregables enumerados.
- [ ] Una cantidad conocida por rama y un total independiente para comprobar que no se duplica.
- [ ] Empresa de laboratorio identificada y comparación exclusivamente con copias autorizadas.

Fuentes de la herramienta: [Exportar BOM a Excel](https://help.solidworks.com/2025/English/SolidWorks/sldworks/t_Bill_of_Materials_-_Save_as_Excel_File.htm) · [Pack and Go](https://help.solidworks.com/2025/english/Solidworks/sldworks/r_pack_go_db.htm) · [Propiedades físicas](https://help.solidworks.com/2024/english/Solidworks/sldworks/t_adding_mass_properties.htm).
