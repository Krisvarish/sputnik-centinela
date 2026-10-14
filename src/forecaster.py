"""
forecaster.py - the SERVING forecaster (Sputnik Centinela v3).

Uses forecast_data.origin_record(), the exact function training used, so
training and serving cannot drift.  Pipeline per request:

    clean daily series -> regime gate -> physics baseline (selected on val)
        -> optional ML correction (only where it passed the gates)
        -> conformal interval (calibrated on held-out satellites)

Fails closed: unsupported regime / too little data -> no forecast, with a reason.
"""
import json
import os

import joblib
import numpy as np
import pandas as pd

import orbit_physics as op
from paths import ART
from forecast_data import HORIZONS, MIN_OBS_21, day_num, origin_record
from ml_residual_leo import SW_FEATS, load_sw

PRODUCT_TARGETS = ["a_km", "inc_deg"]
MAX_AGE_DAYS = 7


class Forecaster:
    def __init__(self, selection=str(ART / "baseline_selection.json"), gate=str(ART / "ml_gate.json"),
                 model_dir=str(ART), conformal=str(ART / "conformal.json"), sw_csv=None):
        self.sel = json.load(open(selection))
        self.gate = json.load(open(gate)) if os.path.exists(gate) else {}
        self.models = {}
        for h, g in self.gate.items():
            if g.get("ship_ml"):
                self.models[int(h)] = joblib.load(os.path.join(model_dir, f"ml_leo_a_h{h}.joblib"))
        self.conf = json.load(open(conformal)) if os.path.exists(conformal) else None
        self.sw = load_sw(sw_csv) if sw_csv else None

    def _sw_features(self, origin_date):
        if self.sw is None:
            return None
        sub = self.sw[self.sw["DATE"] <= pd.Timestamp(origin_date).normalize()]
        return None if sub.empty else sub.iloc[-1][SW_FEATS].to_dict()

    def predict(self, daily, regime, as_of=None):
        """daily: DataFrame in build_series daily format (date, a_km, inc_deg, ecx, ecy, bstar, ecc)."""
        notes = []
        if regime not in op.FORECAST_REGIMES:
            return dict(supported=False, reason=f"regime '{regime}' not supported for forecasting")
        daily = daily.sort_values("date").reset_index(drop=True)
        t = day_num(daily["date"])
        vals = {k: daily[k].values.astype(float) for k in ["a_km", "inc_deg", "ecx", "ecy"]}
        rec = origin_record(t, vals, daily["bstar"].values.astype(float),
                            daily["ecc"].values.astype(float), len(daily) - 1)
        if rec is None:
            return dict(supported=False,
                        reason=f"insufficient data (need >= {MIN_OBS_21} observations in the last 21 days)")
        origin = pd.Timestamp(daily["date"].iloc[-1])
        as_of = pd.Timestamp(as_of) if as_of is not None else pd.Timestamp.now(tz=None).normalize()
        age = int((as_of - origin).days)
        if age > MAX_AGE_DAYS:
            notes.append(f"latest element set is {age} days old; forecast is less reliable")
        sw_feats = self._sw_features(origin)

        out = {}
        for tg in PRODUCT_TARGETS:
            out[tg] = {}
            for h in HORIZONS:
                cand = self.sel.get(f"{regime}|{tg}|{h}", "persist")
                base = float(rec[f"{tg}__{cand}__h{h}"])
                corr, ml_used = 0.0, False
                if regime == op.LEO and tg == "a_km" and h in self.models:
                    m = self.models[h]
                    feats = {k: v for k, v in rec.items() if k.startswith("f_")}
                    feats["f_pred_delta"] = base - float(rec["a_km__last"])
                    if any(c in SW_FEATS for c in m["cols"]):
                        if sw_feats is None:
                            notes.append(f"ML correction at +{h}d skipped (space-weather data unavailable)")
                            feats = None
                        else:
                            feats.update(sw_feats)
                    if feats is not None:
                        corr = m["lam"] * float(m["model"].predict(pd.DataFrame([feats])[m["cols"]])[0])
                        ml_used = True
                point = base + corr
                q = None
                if self.conf:
                    key = f"{regime}|{tg}|{h}"
                    q = self.conf["q"].get(key)
                    if q is not None and self.conf["method"].get(key) == "norm":
                        q = q * (self.conf["floor"][key] + abs(base - float(rec[f"{tg}__last"])))
                out[tg][h] = dict(point=point, baseline=base, baseline_name=cand,
                                  ml_correction=corr, ml_used=ml_used,
                                  lo=None if q is None else point - q,
                                  hi=None if q is None else point + q)
        return dict(supported=True, regime=regime, origin=str(origin.date()), age_days=age,
                    stale=age > MAX_AGE_DAYS, last_a_km=float(rec["a_km__last"]),
                    max_step_30d_km=float(rec["f_max_step30"]), notes=notes, forecasts=out)
