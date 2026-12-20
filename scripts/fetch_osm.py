#!/usr/bin/env python3
"""Fetch OpenStreetMap footprints for a Vung Tau bbox into a compact city.json.

Uses the OSM API map endpoint (not Overpass) so it does not depend on a
particular Overpass instance. Output is intended for a local 3D demo.
"""

from __future__ import annotations

import json
import math
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

# Vung Tau city / urban peninsula. Tight enough to keep the demo responsive.
MIN_LON, MAX_LON = 107.035, 107.125
MIN_LAT, MAX_LAT = 10.315, 10.395
COLS, ROWS = 4, 4
OVERLAP = 0.0015

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "city.json"
OUT.parent.mkdir(parents=True, exist_ok=True)

USER_AGENT = "VungTauWeatherDemo/1.0 (local 3D weather prototype; contact: local user)"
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


def fetch_tile(min_lon: float, min_lat: float, max_lon: float, max_lat: float) -> bytes:
    bbox = ",".join(f"{v:.6f}" for v in (min_lon, min_lat, max_lon, max_lat))
    url = "https://api.openstreetmap.org/api/0.6/map?bbox=" + bbox
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    last_err: Exception | None = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                return resp.read()
        except Exception as exc:  # noqa: BLE001 - report and retry
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"OSM tile failed: {last_err}")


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

            print(f"tile row={row} col={col} bbox={min_lon:.5f},{min_lat:.5f},{max_lon:.5f},{max_lat:.5f}", flush=True)
            xml = fetch_tile(min_lon, min_lat, max_lon, max_lat)
            root = ET.fromstring(xml)

            for node in root.findall("node"):
                nodes[node.get("id")] = (float(node.get("lon")), float(node.get("lat")))

            for way in root.findall("way"):
                wid = way.get("id")
                if wid in ways:
                    continue
                tags = {tag.get("k"): tag.get("v") for tag in way.findall("tag")}
                refs = [nd.get("ref") for nd in way.findall("nd")]
                ways[wid] = (tags, refs)

            time.sleep(1.2)

    buildings: list[dict] = []
    water: list[dict] = []
    roads: list[dict] = []
    skipped = 0

    for wid, (tags, refs) in ways.items():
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
            "bbox": {"min_lon": MIN_LON, "min_lat": MIN_LAT, "max_lon": MAX_LON, "max_lat": MAX_LAT},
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
    size_mb = OUT.stat().st_size / (1024 * 1024)
    print(
        json.dumps(
            {
                "output": str(OUT),
                "size_mb": round(size_mb, 2),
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
