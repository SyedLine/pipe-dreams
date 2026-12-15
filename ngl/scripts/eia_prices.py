"""Mont Belvieu propane spot price (EIA series EER_EPLLPA_PF4_Y44MB_DPG, US$/gal,
verified in the petroleum/pri/spt facet listing). Daily values plus monthly averages."""
from __future__ import annotations

import pandas as pd

from common import eia_series, now_iso, write_json

SID = "EER_EPLLPA_PF4_Y44MB_DPG"


def build() -> dict:
    daily = eia_series("petroleum/pri/spt", SID, "daily", "2022-01-01")
    df = pd.DataFrame(daily)
    df["month"] = df["period"].str[:7]
    monthly = df.groupby("month")["value"].agg(["mean", "count"]).reset_index()
    return {
        "source": "U.S. Energy Information Administration, spot prices: Mont Belvieu, TX propane FOB",
        "source_url": "https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm",
        "retrieved_at": now_iso(),
        "units": "US cents per gallon",
        "id": SID,
        "as_of": daily[-1]["period"],
        # EIA reports $/gal; stored as cents/gal
        "daily": [{"period": x["period"], "value": round(x["value"] * 100, 3)} for x in daily[-120:]],
        "monthly": [
            {"month": r.month, "value": round(r["mean"] * 100, 3), "days": int(r["count"])} for _, r in monthly.iterrows()
        ],
    }


if __name__ == "__main__":
    d = build()
    write_json("propane_prices.json", d)
    print(f"propane_prices.json: Mont Belvieu {d['daily'][-1]['value']:.2f} c/gal on {d['as_of']}")
