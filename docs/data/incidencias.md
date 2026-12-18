# Incidencias del servicio (registro propio)

El GTFS de FGV no trae cierres, tramos suspendidos ni trenes que no paran ([horarios.md](horarios.md) §6). Estas situaciones se registran a mano en `data/manual/incidents.json`. El planificador y las fichas de estación las leen.

**Regla:** solo se registra lo que publica una fuente oficial (FGV, Metrovalencia, Generalitat, Ayuntamiento), con su enlace y la fecha en que se consultó. No se inventan incidencias ni se anticipan cierres. El registro está **vacío** mientras no haya ninguna comprobada.

## Formato

Cada entrada de `incidents`:

| Campo        | Contenido                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `id`         | Identificador único (p. ej. `2027-03-cierre-colon`)                                                  |
| `kind`       | `station-closed`, `section-suspended`, `no-stop` o `special-service`                                 |
| `status`     | `confirmed` (anunciada como hecho) o `preventive` (aviso de posible afectación)                      |
| `stations`   | Ids de estación (`S<stop_id>` o especiales). En un tramo, las estaciones en orden                    |
| `lines`      | Ids de línea (`L1`…) a las que afecta, o `null` si a todas. Obligatorio en `no-stop`                 |
| `from`, `to` | Inicio y fin, ISO 8601 **con desfase** (`2027-03-15T21:00:00+01:00`). `to: null` = hasta nuevo aviso |
| `daily`      | Franja diaria `{start, end}` en hora de Valencia (puede cruzar la medianoche), o `null`              |
| `title`      | Texto breve en `es` (obligatorio), `ca-ES-valencia` y `en`                                           |
| `sources`    | `[{publisher, title, url, date}]`: fuente oficial y fecha de consulta                                |
| `updatedOn`  | Fecha de la última comprobación (`AAAA-MM-DD`)                                                       |

`npm run data:validate` comprueba cada entrada (`incidentProblems` en `src/domain/incidentRegister.ts`): estaciones y líneas existentes, fechas con desfase y en orden, fuente completa y fecha de actualización.

## Efecto

- **Confirmadas** (`src/domain/incidents.ts`, aplicadas en `planScheduled`):
  - **Estación cerrada:** los trenes pasan sin parar, nadie sube ni baja, y no se puede llegar ni salir a pie.
  - **Trenes que no paran:** igual, pero solo para las líneas indicadas.
  - **Tramo suspendido:** ningún tren de esas líneas recorre el tramo, así que el itinerario lo evita o no lo ofrece.
- **Preventivas:** no cambian el itinerario. Se avisan con el texto «Solo es un aviso: el itinerario no lo aplica».
- **Servicio especial:** solo informa. Un servicio especial con horarios necesitaría sus propios viajes, que hoy no existen (Fira València: [../revision-fira](../revision-fira)).

Cada itinerario lista en `schedule.notices` las incidencias vigentes en las estaciones por las que pasa, a la hora en que pasa. El panel las muestra con su tipo («Aviso confirmado» o «Aviso preventivo», en texto y no solo con color), la fuente y la fecha de comprobación. La ficha de estación muestra las vigentes y las anunciadas.
