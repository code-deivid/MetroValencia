"""
Municipio, distrito y barrio de cada estación, a partir de los límites administrativos de
OpenStreetMap (admin_level 8 = municipio; en València, 9 = distrito y 10 = barrio).

Uso: .venv-data/Scripts/python -I scripts/stations/admin.py
     lee data/raw/osm/valencia-latest.osm.pbf y public/data/latest.json
     escribe data/interim/station-admin.json

La posición es la oficial de la parada (GTFS); para las estaciones especiales, que no están en el
GTFS, la de data/manual/special-stations.json. Se comprueba con un punto en polígono sobre las
áreas multipolígono que monta libosmium. Datos © colaboradores de OpenStreetMap, ODbL 1.0.
"""

import json
from pathlib import Path

import osmium

SRC = Path("data/raw/osm/valencia-latest.osm.pbf")
OUT = Path("data/interim/station-admin.json")
LATEST = json.loads(Path("public/data/latest.json").read_text(encoding="utf8"))["version"]
STATIONS = json.loads(
    Path(f"public/data/{LATEST}/service/stations.json").read_text(encoding="utf8")
)
SPECIAL = json.loads(Path("data/manual/special-stations.json").read_text(encoding="utf8"))["stations"]
STATIONS += [{"id": s["id"], "lon": s["position"][0], "lat": s["position"][1]} for s in SPECIAL]
LEVELS = {"8", "9", "10"}
BBOX = (-0.75, 39.0, -0.2, 39.75)


def contains(ring, lon, lat):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


class Areas(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.found = []

    def area(self, a):
        tags = a.tags
        if tags.get("boundary") != "administrative" or tags.get("admin_level") not in LEVELS:
            return
        polys = []
        for outer in a.outer_rings():
            ring = [(n.lon, n.lat) for n in outer]
            holes = [[(n.lon, n.lat) for n in inner] for inner in a.inner_rings(outer)]
            polys.append((ring, holes))
        xs = [p[0] for poly in polys for p in poly[0]]
        ys = [p[1] for poly in polys for p in poly[0]]
        if not xs or max(xs) < BBOX[0] or min(xs) > BBOX[2] or max(ys) < BBOX[1] or min(ys) > BBOX[3]:
            return
        self.found.append(
            {
                "level": tags.get("admin_level"),
                "name": tags.get("name"),
                "name_ca": tags.get("name:ca"),
                "name_es": tags.get("name:es"),
                "wikidata": tags.get("wikidata"),
                "osm": f"{'relation' if a.from_way() is False else 'way'}/{a.orig_id()}",
                "polys": polys,
                "box": (min(xs), min(ys), max(xs), max(ys)),
            }
        )


handler = Areas()
handler.apply_file(str(SRC), locations=True)

out = {}
for s in STATIONS:
    lon, lat = s["lon"], s["lat"]
    hit = {}
    for area in handler.found:
        x0, y0, x1, y1 = area["box"]
        if not (x0 <= lon <= x1 and y0 <= lat <= y1):
            continue
        for ring, holes in area["polys"]:
            if contains(ring, lon, lat) and not any(contains(h, lon, lat) for h in holes):
                hit[area["level"]] = {k: area[k] for k in ("name", "name_ca", "name_es", "wikidata", "osm")}
                break
    out[s["id"]] = {
        "municipality": hit.get("8"),
        "district": hit.get("9"),
        "neighbourhood": hit.get("10"),
    }

OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8")
missing = [k for k, v in out.items() if not v["municipality"]]
print(f"{len(out)} estaciones; sin municipio: {missing}")
