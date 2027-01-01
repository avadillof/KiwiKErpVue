# Identificación local de artículos

Abrir desde esta carpeta con Node y JDK configurados. En PowerShell:

    $env:CAD_PORT='4314'
    node local.mjs

Entrar en http://127.0.0.1:4314/ → Catálogo. Las cifras de estado incluyen la raíz y los internos CAD. Las necesidades respetan el suministro elegido. No hay consulta de existencias.

## Exportación autorizada

En la copia de pruebas autorizada o en Triskelion, un administrador puede usar leerCatalogo de exportarConsulta.mjs con un cliente GET autenticado de ese entorno. El módulo carece de destino propio. Comprobar previamente origen y empresa. Cargar el JSON resultante en Catálogo. También se admite una exportación con la estructura siguiente.

- origin («Triskelion» o «Copia de pruebas autorizada»), date (ISO), totalElements (número de fichas de origen), complete (booleano), products (array).
- Por producto usar los campos de ProductsDTO pkid, code, description, active, technicalClassPath, uom, technicalAttributeValues, manufacturingNature, supplyStrategy y manufacturingProcessLabel. Añadir boms con las revisiones de lista. Completar configuration, revision y revisions desde fuente técnica acreditada, preservando los ceros iniciales. La revisión de lista o proceso no acredita la de pieza.
- Incluir inactivos y variantes. Solo declarar complete si hay cobertura integral verificada en Ingeniería. Un subconjunto filtrado queda parcial. El adaptador devuelve siempre complete falso hasta esa comprobación.
- Guardar localmente y Recuperar borrador usan la misma dirección, STEP, configuración, revisión, paquete y huella de catálogo. Tras recargar, volver a elegir el mismo JSON antes de recuperar. Las fichas se leen en memoria. Para eliminar el borrador borrar los datos del sitio local.
- El botón de alta deja una intención pendiente si falta cobertura. Reutilizar, cambiar configuración y nueva revisión son borradores que no invocan servicios de escritura.

## Validación

node pruebas03.mjs ejecuta Chrome con el caso real y un catálogo sintético aislado de prueba. node comprobar203.mjs comprueba huellas y transformaciones de las dos ocurrencias contra el ZIP original. No genera BOM ni mallas.
