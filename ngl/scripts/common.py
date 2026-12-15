"""Shared helpers for the NGL data build.

Every output JSON carries source, source_url, retrieved_at and units. Outputs are
written to public/ngl/ so the static site can read them (the browser only reads JSON).
If a fetch fails, the previous JSON is kept and the script exits non-zero so the
GitHub Action fails loudly instead of publishing empty data.
"""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "ngl-data"
CONTENT = ROOT / "ngl" / "content"
RAW = ROOT / "ngl" / "raw"

EIA_BASE = "https://api.eia.gov/v2"


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def eia_key() -> str:
    key = os.environ.get("EIA_API_KEY")
    if not key:
        env = ROOT / ".env.local"
        if env.exists():
            for line in env.read_text().splitlines():
                if line.startswith("EIA_API_KEY="):
                    key = line.split("=", 1)[1].strip().strip('"')
    if not key:
        sys.exit("EIA_API_KEY not set (repo secret in CI, .env.local locally)")
    return key


def eia_series(route: str, series: str, frequency: str, start: str) -> list[dict]:
    """All observations of one EIA v2 series since `start`, oldest first: [{period, value}]."""
    params = {
        "api_key": eia_key(),
        "frequency": frequency,
        "data[0]": "value",
        "facets[series][]": series,
        "start": start,
        "sort[0][column]": "period",
        "sort[0][direction]": "asc",
        "length": 5000,
    }
    last_err = None
    for attempt in range(3):
        try:
            r = requests.get(f"{EIA_BASE}/{route}/data/", params=params, timeout=60)
            r.raise_for_status()
            rows = r.json()["response"]["data"]
            out = [{"period": x["period"], "value": float(x["value"])} for x in rows if x.get("value") not in (None, "")]
            if not out:
                raise ValueError(f"EIA {series}: no data")
            return out
        except Exception as e:  # noqa: BLE001  (retry any network/parse error)
            last_err = e
            time.sleep(2 * (attempt + 1))
    # never print the URL: it contains the API key
    raise RuntimeError(f"EIA {series} failed: {type(last_err).__name__}: {str(last_err).split('api_key')[0]}")


def write_json(name: str, payload: dict) -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n")
    return path


def read_json(name: str) -> dict | None:
    path = OUT / name
    return json.loads(path.read_text()) if path.exists() else None
