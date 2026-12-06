import math
import os
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

from fastapi import HTTPException
from shapely.geometry import LineString, Point
import json


def plan_road(points, boundary):
    def allowed(x, y):
        return 50.70 <= x <= 51.65 and 24.45 <= y <= 26.20 and boundary.covers(Point(x, y))

    if not all(allowed(lon, lat) for lat, lon in points):
        raise HTTPException(422, "Choose all stops inside Qatar")
    if any(a == b for a, b in zip(points, points[1:])):
        raise HTTPException(422, "Consecutive stops must be different")
    base = os.getenv("OSRM_URL", "https://router.project-osrm.org").rstrip("/")
    coords = ";".join(f"{lon:.6f},{lat:.6f}" for lat, lon in points)
    radiuses = ";".join(["150"] * len(points))
    url = f"{base}/route/v1/driving/{coords}?overview=full&geometries=geojson&radiuses={radiuses}"
    try:
        with urlopen(url, timeout=10) as response:
            raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("oversize route")
        result = json.loads(raw)
        if result.get("code") in {"NoRoute", "NoSegment"}:
            raise HTTPException(422, "No connected road found near these stops")
        geometry = result["routes"][0]["geometry"]
        line = geometry["coordinates"]
        if geometry["type"] != "LineString" or not 2 <= len(line) <= 12000:
            raise ValueError("invalid route")
        if not all(len(p)==2 and all(isinstance(n,(float,int)) and math.isfinite(n) for n in p) for p in line):
            raise ValueError("invalid coordinate")
        path = LineString(line)
        if not path.length:
            raise HTTPException(422, "Stops resolve to the same road position")
        west,south,east,north = path.bounds
        if west < 50.70 or east > 51.65 or south < 24.45 or north > 26.20 or not boundary.covers(path):
            raise HTTPException(422, "Road route leaves the Qatar boundary")
        return {"name":"Driving route","points":[[lat,lon] for lon,lat in line]}
    except HTTPError as exc:
        if exc.code == 400:
            raise HTTPException(422, "No usable driving route for these stops") from exc
        raise HTTPException(503, "Road planner unavailable") from exc
    except (URLError, OSError, TypeError, KeyError, ValueError, IndexError, AttributeError) as exc:
        raise HTTPException(503, "Road planner unavailable") from exc
