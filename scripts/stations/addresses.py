"""
Direcciones postales de estaciones etiquetadas en OpenStreetMap: solo objetos de estación o parada
(railway=station|halt|tram_stop, public_transport=station|stop_position|platform, o un edificio
building=train_station) a menos de 150 m de la parada oficial (GTFS) y con addr:street.
No se deduce ninguna dirección de la calle más cercana.

Uso: .venv-data/Scripts/python -I scripts/stations/addresses.py
     escribe data/interim/station-addresses.json. Datos © colaboradores de OpenStreetMap, ODbL 1.0.
"""

import json
import math
from pathlib import Path

import osmium

SRC = Path("data/raw/osm/valencia-latest.osm.pbf")
OUT = Path("data/interim/station-addresses.json")
LATEST = json.loads(Path("public/data/latest.json").read_text(encoding="utf8"))["version"]
STATIONS = json.loads(
    Path(f"public/data/{LATEST}/service/stations.json").read_text(encoding="utf8")
)


def is_station(tags):
    return (
        tags.get("railway") in {"station", "halt", "tram_stop"}
        or tags.get("public_transport") in {"station", "stop_position", "platform"}
        or tags.get("building") == "train_station"
    )


def metres(a, b):
    return 6371000 * math.hypot(
        math.radians(b[1] - a[1]), math.radians(b[0] - a[0]) * math.cos(math.radians(a[1]))
    )


class Finder(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.hits = []

    def add(self, kind, oid, tags, at):
        if "addr:street" not in tags or not is_station(tags):
            return
        self.hits.append(
            {
                "osm": f"{kind}/{oid}",
                "name": tags.get("name"),
                "street": tags.get("addr:street"),
                "number": tags.get("addr:housenumber"),
                "postcode": tags.get("addr:postcode"),
                "city": tags.get("addr:city"),
                "at": at,
            }
        )

    def node(self, n):
        self.add("node", n.id, n.tags, (n.location.lon, n.location.lat))

    def way(self, w):
        if "addr:street" not in w.tags or not is_station(w.tags):
            return
        pts = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
        if pts:
            self.add("way", w.id, w.tags, (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)))


finder = Finder()
finder.apply_file(str(SRC), locations=True)
out = {}
for s in STATIONS:
    near = sorted(
        ((metres((s["lon"], s["lat"]), h["at"]), h) for h in finder.hits),
        key=lambda x: x[0],
    )
    near = [(d, h) for d, h in near if d <= 150]
    if near:
        d, h = near[0]
        out[s["id"]] = {**{k: v for k, v in h.items() if k != "at"}, "distance": round(d)}
OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8")
print(len(out), "estaciones con dirección en OSM")
