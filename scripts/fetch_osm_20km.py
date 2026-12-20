#!/usr/bin/env python3
"""Fetch a 20 km-radius OSM extract around the current Vung Tau map center.

The OSM API map endpoint is tiled because a single large bbox is unreliable.
This script uses the same approach as scripts/fetch_osm.py but writes a
separate dataset so the detailed core can remain a fallback.
"""

from __future__ import annotations

import json
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

# Current map center (world x=800, z=200) is around 107.087, 10.357.
# 20 km radius -> roughly 0.181 deg latitude and 0.183 deg longitude.
MIN_LON, MAX_LON = 106.90, 107.27
MIN_LAT, MAX_LAT = 10.17, 10.54
COLS, ROWS = 8, 8
OVERLAP = 0.0015
MAX_ELEMENTS_PER_TILE = 45000
MAX_SPLIT_DEPTH = 2

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "city-20km.json"
OUT.parent.mkdir(parents=True, exist_ok=True)

USER_AGENT = "VungTauWeatherDemo/1.0 (local 3D weather prototype)"
OSM_IPS = [
    "151.101.1.55",
    "151.101.65.55",
    "151.101.129.55",
    "151.101.193.55",
]

EXCLUDED_HIGHWAYS = {
    "footway",
    "path",
    "cycleway",
    "steps",
    "pedestrian",
    "construction",
    "proposed",
    "abandoned",
    "platform",
    "bus_stop",
    "services",
    "road",
    "tie",
    "corridor",
}


def run_curl(bbox: str, out_path: Path) -> bool:
    url = "https://api.openstreetmap.org/api/0.6/map?bbox=" + bbox
    last = ""
    for ip in OSM_IPS + [None]:
        cmd = ["curl", "-sS", "--max-time", "90", "-A", USER_AGENT]
        if ip:
            cmd += ["--resolve", f"api.openstreetmap.org:443:{ip}"]
        cmd += [url, "-o", str(out_path)]
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode == 0 and out_path.exists():
            head = out_path.read_text(encoding="utf-8", errors="ignore")[:2000]
            if "<osm" in head:
                return True
            last = "invalid OSM response"
        else:
            last = result.stderr.strip() or f"exit {result.returncode}"
    print(f"  fetch failed: {last[:300]}")
    return False


def parse_osm(xml_path: Path):
    root = ET.parse(xml_path).getroot()
    if root.tag != "osm":
        raise ValueError("OSM response is not an osm document")
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.findall("node")}
    ways = {}
    for way in root.findall("way"):
        wid = way.get("id")
        if wid in ways:
            continue
        tags = {tag.get("k"): tag.get("v") for tag in way.findall("tag")}
        refs = [nd.get("ref") for nd in way.findall("nd")]
        ways[wid] = (tags, refs)
    return nodes, ways


def fetch_bbox(
    min_lon: float,
    min_lat: float,
    max_lon: float,
    max_lat: float,
    nodes: dict,
    ways: dict,
    depth: int = 0,
) -> None:
    bbox = ",".join(f"{v:.6f}" for v in (min_lon, min_lat, max_lon, max_lat))
    print(f"  fetch {bbox} depth={depth}", flush=True)
    with tempfile.NamedTemporaryFile(suffix=".xml", delete=False) as tmp:
        xml_path = Path(tmp.name)
    try:
        if not run_curl(bbox, xml_path):
            return
        try:
            tile_nodes, tile_ways = parse_osm(xml_path)
        except Exception as exc:  # noqa: BLE001
            print(f"  parse failed: {exc}")
            return

        count = len(tile_nodes) + len(tile_ways)
        if count > MAX_ELEMENTS_PER_TILE and depth < MAX_SPLIT_DEPTH:
            mid_lon = (min_lon + max_lon) / 2
            mid_lat = (min_lat + max_lat) / 2
            print(f"  splitting large tile ({count} elements)", flush=True)
            fetch_bbox(min_lon, min_lat, mid_lon, mid_lat, nodes, ways, depth + 1)
            fetch_bbox(mid_lon, min_lat, max_lon, mid_lat, nodes, ways, depth + 1)
            fetch_bbox(min_lon, mid_lat, mid_lon, max_lat, nodes, ways, depth + 1)
            fetch_bbox(mid_lon, mid_lat, max_lon, max_lat, nodes, ways, depth + 1)
            return

        nodes.update(tile_nodes)
        ways.update(tile_ways)
    finally:
        xml_path.unlink(missing_ok=True)


def parse_number(value: str | None, default: float = 0.0) -> float:
    if value is None:
        return default
    try:
        return float(value.replace(",", "."))
    except ValueError:
        return default


def parse_int(value: str | None, default: int = 0) -> int:
    if value is None:
        return default
    try:
        return int(float(value))
    except ValueError:
        return default


def main() -> None:
    lon_step = (MAX_LON - MIN_LON) / COLS
    lat_step = (MAX_LAT - MIN_LAT) / ROWS
    nodes: dict[str, tuple[float, float]] = {}
    ways: dict[str, tuple[dict[str, str], list[str]]] = {}

    for row in range(ROWS):
        for col in range(COLS):
            min_lon = max(MIN_LON, MIN_LON + col * lon_step - OVERLAP)
            max_lon = min(MAX_LON, MIN_LON + (col + 1) * lon_step + OVERLAP)
            min_lat = max(MIN_LAT, MIN_LAT + row * lat_step - OVERLAP)
            max_lat = min(MAX_LAT, MIN_LAT + (row + 1) * lat_step + OVERLAP)
            print(f"tile row={row} col={col}", flush=True)
            fetch_bbox(min_lon, min_lat, max_lon, max_lat, nodes, ways)
            time.sleep(0.8)

    buildings: list[dict] = []
    water: list[dict] = []
    roads: list[dict] = []
    skipped = 0

    for tags, refs in ways.values():
        if not all(ref in nodes for ref in refs):
            skipped += 1
            continue
        coords = [nodes[ref] for ref in refs]
        if len(coords) < 2:
            continue
        closed = coords[0] == coords[-1]
        ring = coords[:-1] if closed else coords
        if len(ring) < 3:
            continue

        if tags.get("building") and tags.get("building") != "no":
            levels = parse_int(tags.get("building:levels"))
            height = parse_number(tags.get("height"))
            if height <= 0:
                height = levels * 3.0 if levels > 0 else 10.0
            height = max(3.0, min(80.0, height))
            buildings.append(
                {
                    "ring": [[round(x, 7), round(y, 7)] for x, y in ring],
                    "height": round(height, 1),
                    "levels": levels or None,
                    "name": tags.get("name"),
                }
            )
            continue

        is_water = (
            tags.get("natural") == "water"
            or tags.get("waterway") == "riverbank"
            or tags.get("landuse") in {"reservoir", "basin"}
            or tags.get("water") is not None
        )
        if is_water and closed and len(ring) >= 4:
            water.append(
                {
                    "ring": [[round(x, 7), round(y, 7)] for x, y in ring],
                    "name": tags.get("name"),
                }
            )
            continue

        highway = tags.get("highway")
        if highway and highway not in EXCLUDED_HIGHWAYS and tags.get("area") != "yes":
            if len(coords) >= 2:
                roads.append(
                    {
                        "points": [[round(x, 7), round(y, 7)] for x, y in coords],
                        "class": highway,
                    }
                )

    data = {
        "meta": {
            "source": "OpenStreetMap",
            "license": "ODbL",
            "retrieved_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "bbox": {
                "min_lon": MIN_LON,
                "min_lat": MIN_LAT,
                "max_lon": MAX_LON,
                "max_lat": MAX_LAT,
            },
            "radius_km": 20,
            "tile_count": COLS * ROWS,
            "nodes": len(nodes),
            "ways": len(ways),
            "incomplete_ways_skipped": skipped,
        },
        "buildings": buildings,
        "water": water,
        "roads": roads,
    }
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(
        json.dumps(
            {
                "output": str(OUT),
                "size_mb": round(OUT.stat().st_size / (1024 * 1024), 2),
                "buildings": len(buildings),
                "water": len(water),
                "roads": len(roads),
                "incomplete_ways_skipped": skipped,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
