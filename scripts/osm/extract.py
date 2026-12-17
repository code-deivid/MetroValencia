"""
Extrae del PBF de Geofabrik la infraestructura ferroviaria relevante para Metrovalencia.

Uso: .venv-data/Scripts/python scripts/osm/extract.py [entrada.pbf] [salida.json]
     por defecto data/raw/osm/valencia-latest.osm.pbf -> data/interim/osm-rail.json

Conserva la topología: cada vía se guarda con la lista completa de sus nodos (ids y coordenadas),
de modo que dos vías que comparten un nodo quedan conectadas en el grafo. No simplifica nada.

Se extrae:
  - relaciones de ruta con network/operator de Metrovalencia/FGV (y sus miembros, aunque no tengan
    etiqueta ferroviaria) y relaciones stop_area con nombre;
  - todas las vías railway=subway|light_rail|tram|rail|narrow_gauge dentro del área metropolitana
    (incluidas las de servicio: agujas, apartaderos, cocheras), para no perder conexiones;
  - vías railway=construction|proposed como infraestructura futura (nunca se usan para enrutar);
  - nodos de parada/estación (railway=station|halt|stop|tram_stop, public_transport=*);
  - los pasillos peatonales que el registro data/manual/transfers.json cita por su id de vía.

Datos © colaboradores de OpenStreetMap, ODbL 1.0.
"""

import json
from importlib import metadata
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import osmium

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "data/raw/osm/valencia-latest.osm.pbf")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "data/interim/osm-rail.json")
TRANSFERS = Path("data/manual/transfers.json")

# Área metropolitana con margen (la red va de 39,08 a 39,63 N y de -0,60 a -0,32 E).
BBOX = (-0.75, 39.0, -0.2, 39.75)  # oeste, sur, este, norte

RAIL = {"subway", "light_rail", "tram", "rail", "narrow_gauge"}
FUTURE = {"construction", "proposed"}
NETWORK_RE = re.compile(r"metrovalencia|fgv|ferrocarrils de la generalitat", re.I)
STOP_RAILWAY = {"station", "halt", "stop", "tram_stop"}
WAY_TAGS = (
    "railway", "service", "usage", "gauge", "electrified", "tunnel", "bridge", "layer",
    "covered", "operator", "name", "ref", "construction", "proposed", "oneway",
    "railway:preferred_direction",
)
NODE_TAGS = ("railway", "public_transport", "name", "name:ca", "name:es", "official_name",
             "alt_name", "old_name", "ref", "operator", "network", "subway", "tram",
             "light_rail", "train", "station", "wikidata", "local_ref")


def inside(lon: float, lat: float) -> bool:
    return BBOX[0] <= lon <= BBOX[2] and BBOX[1] <= lat <= BBOX[3]


def pick(tags, keys):
    return {k: tags[k] for k in keys if k in tags}


def main() -> None:
    t0 = time.time()
    header = osmium.io.Reader(str(SRC), osmium.osm.osm_entity_bits.NOTHING).header()
    data_timestamp = header.get("osmosis_replication_timestamp") or None

    # Paso 1: relaciones (rutas de Metrovalencia/FGV y áreas de parada).
    relations = []
    member_ways: set[int] = set()
    member_nodes: set[int] = set()
    for rel in osmium.FileProcessor(str(SRC), osmium.osm.RELATION):
        tags = rel.tags
        rtype = tags.get("type")
        is_route = rtype in ("route", "route_master") and NETWORK_RE.search(
            " ".join(tags.get(k, "") for k in ("network", "operator", "name"))
        )
        is_stop_area = tags.get("public_transport") == "stop_area" and "name" in tags
        if not (is_route or is_stop_area):
            continue
        members = [{"type": m.type, "ref": m.ref, "role": m.role} for m in rel.members]
        relations.append({"id": rel.id, "tags": dict(tags), "members": members, "kind": "route" if is_route else "stop_area"})
        if is_route:
            member_ways.update(m.ref for m in rel.members if m.type == "w")
            member_nodes.update(m.ref for m in rel.members if m.type == "n")

    # Paso 2: vías y nodos con coordenadas (la cabecera de vías necesita las posiciones de sus nodos).
    ways = []
    future_ways = []
    foot_ways = []
    transfers = json.loads(TRANSFERS.read_text(encoding="utf-8"))["transfers"]
    wanted_foot = {way for t in transfers for way in t["osmWays"] or []}
    stops = {}
    proc = osmium.FileProcessor(str(SRC), osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for obj in proc:
        if obj.is_node():
            tags = obj.tags
            relevant = tags.get("railway") in STOP_RAILWAY or "public_transport" in tags
            if (relevant or obj.id in member_nodes) and obj.location.valid() and inside(obj.location.lon, obj.location.lat):
                stops[obj.id] = {"lon": round(obj.location.lon, 7), "lat": round(obj.location.lat, 7), "tags": pick(tags, NODE_TAGS)}
            continue
        tags = obj.tags
        railway = tags.get("railway")
        is_member = obj.id in member_ways
        is_foot = obj.id in wanted_foot
        if railway not in RAIL and railway not in FUTURE and not is_member and not is_foot:
            continue
        try:
            coords = [(n.ref, round(n.location.lon, 7), round(n.location.lat, 7)) for n in obj.nodes]
        except osmium.InvalidLocationError:
            continue
        if not coords or not any(inside(lon, lat) for _, lon, lat in coords):
            continue
        if is_foot:
            foot_ways.append({"id": obj.id, "tags": dict(tags), "coords": [[c[1], c[2]] for c in coords]})
            continue
        record = {
            "id": obj.id,
            "tags": pick(tags, WAY_TAGS),
            "nodes": [c[0] for c in coords],
            "coords": [[c[1], c[2]] for c in coords],
            "member": is_member,
        }
        (future_ways if railway in FUTURE and not is_member else ways).append(record)

    missing = sorted(member_ways - {w["id"] for w in ways})
    result = {
        "source": str(SRC),
        "dataTimestamp": data_timestamp,
        "extractedAt": datetime.now(timezone.utc).isoformat(),
        "tool": f"pyosmium {metadata.version('osmium')}",
        "license": "ODbL 1.0 — © colaboradores de OpenStreetMap",
        "bbox": BBOX,
        "relations": relations,
        "ways": ways,
        "futureWays": future_ways,
        "footWays": foot_ways,
        "stops": stops,
        "missingMemberWays": missing,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    routes = sum(1 for r in relations if r["kind"] == "route")
    print(
        f"{OUT}: datos OSM a {data_timestamp}; {routes} relaciones de ruta, "
        f"{len(relations) - routes} stop_area, {len(ways)} vías, {len(future_ways)} vías futuras, "
        f"{len(foot_ways)} pasillos peatonales, "
        f"{len(stops)} nodos de parada; vías miembro fuera del área (otras redes): {len(missing)}; {time.time() - t0:.1f} s"
    )


if __name__ == "__main__":
    main()
