# Vías y andenes: modelo y criterio

**Estado: preparado, sin datos.** El registro `data/manual/platforms.json` está vacío y la aplicación no muestra ninguna vía.

## 1. Por qué no hay datos

- El GTFS de FGV no trae vías ni andenes.
- OpenStreetMap dibuja las vías, pero no dice qué servicio usa cada una.
- El sentido de circulación tampoco basta: no permite deducir si un tren sale por la vía 1 o por la 2.

**Regla:** una vía solo entra en el registro si alguien la ha visto en la señalización o la publica FGV. Si no, se omite. Nunca se deduce.

## 2. Modelo

Tipos y validación en `scripts/network/platforms.ts`. Una asignación por estación, línea y sentido:

| Campo          | Significado                                                                            |
| -------------- | -------------------------------------------------------------------------------------- |
| `station`      | Estación (`S79`)                                                                       |
| `line`         | Línea (`L3`)                                                                           |
| `direction`    | Sentido de circulación, `0` o `1`, como en `service/variants.json`                     |
| `destinations` | Destinos comerciales a los que se aplica; `null` si vale para todos los de ese sentido |
| `variants`     | Variantes de servicio a las que se limita; `null` si vale para todas                   |
| `track`        | Vía, tal como aparece en la señalización                                               |
| `platform`     | Andén, solo si la señalización lo distingue de la vía                                  |
| `status`       | `verified`, `probable` u `outdated`. **Solo se podrá mostrar `verified`**              |
| `source`       | Tipo (`photo`, `official`, `field`), referencia y fecha                                |
| `verifiedOn`   | Última comprobación                                                                    |
| `notes`        | Observaciones                                                                          |
| `exceptions`   | Casos conocidos en los que cambia: incidencias, cocheras, servicios especiales         |

Ejemplo **ficticio** de la forma de una entrada, no es un dato:

```jsonc
{
  "station": "S…",
  "line": "L…",
  "direction": 0,
  "destinations": null,
  "variants": null,
  "track": "…",
  "platform": null,
  "status": "verified",
  "source": {
    "type": "photo",
    "reference": "panel del andén, foto del autor",
    "date": "AAAA-MM-DD",
  },
  "verifiedOn": "AAAA-MM-DD",
  "notes": null,
  "exceptions": [],
}
```

`npm run data:build` rechaza el registro si cita una estación, un destino o una variante que no existen, si falta la fuente o la fecha, o si dos entradas comprobadas dan vías distintas al mismo servicio.

## 3. Qué tiene que probar una foto

1. La estación: rótulo visible o lugar inequívoco.
2. La vía: número o letra en la señalización.
3. El servicio: línea y destino en el mismo cartel o panel.
4. La fecha.

Un teleindicador prueba la vía de **ese** tren ese día. Para pasar a `verified` hace falta un cartel fijo o varias observaciones coincidentes; mientras tanto, `probable`. La primera estación prevista es Alboraia Palmaret, con las fotos que aporte el autor. No se van a recopilar ahora las 143.

## 4. Uso previsto

Cuando haya datos, se publicarán en `service/platforms.json`, solo los `verified`. Una única función resolverá la vía a partir de estación y variante, y la usarán las próximas salidas, la ficha, las instrucciones del planificador, los transbordos y el diagrama del itinerario. Si no encuentra nada, la interfaz no dice nada: ni «vía desconocida» ni un hueco.

La vía se presentará como **habitual**, nunca como garantizada: puede cambiar con incidencias u operativas especiales.
