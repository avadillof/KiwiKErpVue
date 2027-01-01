# Seis hojas del lector de ingeniería

## Centros

| Columna | Campo | Obligatoria | Regla |
|---|---|---|---|
| Código | code | Sí | Se guarda tal cual, hasta 50 caracteres. |
| Descripción | description | Sí | Nombre del centro, hasta 145 caracteres. |
| Tipo | type | Condicional u opcional | Máquina, Puesto de trabajo, Línea, Área o Externo. Obligatorio si el centro es nuevo. |
| Capacidad | capacity | Condicional u opcional | Trabajos a la vez: entero de 1 en adelante. Obligatoria si el centro es nuevo. |

## Fases

| Columna | Campo | Obligatoria | Regla |
|---|---|---|---|
| Código | code | Sí | Se guarda tal cual, hasta 50 caracteres. |
| Descripción | description | Sí | Hasta 145 caracteres. |
| Centro de trabajo | center | Condicional u opcional | Código del centro: de la hoja Centros o ya existente. |
| Categoría | category | Condicional u opcional | Opcional. Si la dejas vacía se usa la que elijas en el asistente para las fases nuevas. |

## Procesos

| Columna | Campo | Obligatoria | Regla |
|---|---|---|---|
| Código | code | Sí | Código de origen. Si lo comparten varios artículos, repítelo en una fila por artículo. |
| Descripción | description | Sí | Hasta 145 caracteres. |
| Artículo asociado | article | Condicional u opcional | Código del artículo que se fabrica con esta ruta. |
| Revisión | revision | Sí | Hasta 20 caracteres. Se crea en borrador. |
| Notas | notes | Condicional u opcional | Opcional. Se guardan con el proceso nuevo, por ejemplo qué fases no se importan y por qué. En uno que ya existe no se cambian. |

## Operaciones

| Columna | Campo | Obligatoria | Regla |
|---|---|---|---|
| Código proceso | process | Sí | El de la hoja Procesos. |
| Artículo | article | Condicional u opcional | Obligatorio si varios artículos comparten el proceso: dice de cuál es la operación. |
| Secuencia | sequence | Condicional u opcional | Posición de la operación en KiwiKERP: 10, 20, 30… sin repetir en la ruta. Déjala vacía en toda la ruta para que salga de la Prioridad de origen. |
| Código fase | phase | Sí | De la hoja Fases o ya existente. |
| Preparación | setup | Condicional u opcional | Minutos de preparar la máquina: una vez por orden, no por pieza. Hasta 4 decimales. |
| Minutos por unidad | unit | Condicional u opcional | Minutos de ejecución de cada pieza, sin la preparación. Hasta 4 decimales. |
| Espera | wait | Condicional u opcional | Minutos de espera al terminar la operación. |
| Espera obligatoria | waitMandatory | Condicional u opcional | Sí o No. Vacío equivale a No. |
| Dependencias | dependencies | Condicional u opcional | Secuencias a las que espera, separadas por punto y coma (10;20). Escribe INICIO si no espera a ninguna. Solo la primera puede ir vacía. Con Prioridad de origen y sin Secuencia, déjala vacía: se generan. |
| Prioridad de origen | priority | Condicional u opcional | Orden en el sistema de origen: de menor a mayor. El 0 vale y va primero; vacío no es 0. Se guarda como referencia en la revisión. |
| Fase sin tiempo | zeroTime | Condicional u opcional | Solo si no hay minutos: «Operación de duración cero» si se hace de verdad, o «No se aplica» para no crearla. |

## Materiales

| Columna | Campo | Obligatoria | Regla |
|---|---|---|---|
| Artículo padre | parent | Sí | Código del artículo que se fabrica. |
| Componente | component | Sí | Código del artículo. Una sola fila por componente en cada lista. |
| Cantidad | quantity | Sí | Por unidad del padre, hasta 6 decimales. |
| Unidad | unit | Sí | Nombre exacto de la unidad en KiwiKERP. |
| Revisión de lista | revision | Sí | Hasta 30 caracteres. Se crea en borrador. |

## Vinculaciones

| Columna | Campo | Obligatoria | Regla |
|---|---|---|---|
| Artículo | article | Sí | Una fila por artículo. |
| Proceso | process | Condicional u opcional | Código de origen o ya existente. Vacío si todavía no tiene ruta. |
| Revisión de ruta | routeRevision | Condicional u opcional | Obligatoria si indicas el proceso. |
| Revisión de lista | bomRevision | Condicional u opcional | Vacía si el artículo no lleva lista de materiales. |
| Clase de producto | productClass | Condicional u opcional | Opcional. Clase técnica ya existente: su nombre o la ruta completa. Vacía: no se cambia. Si el artículo ya tiene otra clase específica, se avisa y no se sustituye. |
| Estrategia de suministro | strategy | Condicional u opcional | Opcional. Producto estándar, Compra directa, Fabricación interna, Fabricación externa o Fabricación o compra. Vacía: no se cambia. Las que fabrican necesitan una clase técnica específica. |
