"""Run every NGL source script and write JSON to public/ngl/ (served by the static site).

Order matters: prices and the weekly balance feed the projection and the arb.
If a source fails, its previous JSON stays in place (marked stale in meta.json) and this
script exits non-zero after trying the rest, so the GitHub Action fails loudly instead of
silently publishing empty or partial data.
"""
from __future__ import annotations

import json
import sys
import traceback

import arb
import cer_exports
import drivers
import global_lpg
import noaa_hdd
import statcan_gas
import eia_prices
import eia_propane
import projection
from common import CONTENT, now_iso, read_json, write_json

STEPS = [
    ("propane_weekly.json", eia_propane.build),
    ("propane_prices.json", eia_prices.build),
    ("canada_exports.json", cer_exports.build),
    ("hdd.json", noaa_hdd.build),
    ("canada_gas.json", statcan_gas.build),
    ("propane_projection.json", projection.build),
    ("arb.json", arb.build),
    ("drivers.json", drivers.build),
    ("global_lpg.json", global_lpg.build),
]


def main() -> int:
    prev = read_json("meta.json") or {}
    meta = {"built_at": now_iso(), "sources": {}}
    failures = []
    for name, fn in STEPS:
        try:
            write_json(name, fn())
            meta["sources"][name] = {"ok": True, "updated_at": meta["built_at"]}
            print(f"ok    {name}")
        except Exception as e:  # noqa: BLE001
            failures.append(name)
            last = prev.get("sources", {}).get(name, {}).get("updated_at")
            meta["sources"][name] = {"ok": False, "updated_at": last, "error": f"{type(e).__name__}: {e}"[:300]}
            print(f"FAIL  {name}: kept last good file (updated {last})", file=sys.stderr)
            traceback.print_exc()

    # Hand-maintained content the site reads (CP and freight tables are already inside arb.json)
    note = (CONTENT / "desk_note.md").read_text().strip()
    drivers_md = (CONTENT / "drivers.md").read_text().strip()
    meta["desk_note"] = note  # empty -> the site shows nothing (the draft is never published)
    meta["drivers"] = drivers_md
    write_json("meta.json", meta)
    write_json("content.json", {"desk_note": note, "drivers": drivers_md, "assumptions": json.loads((CONTENT / "assumptions.json").read_text()),
                                "nodes": json.loads((CONTENT / "nodes.json").read_text())["nodes"]})
    if failures:
        print(f"{len(failures)} source(s) failed: {', '.join(failures)}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
