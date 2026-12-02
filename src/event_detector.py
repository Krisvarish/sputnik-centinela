"""
event_detector.py - physics-based ORBIT-CHANGE EVENT detector (v3).

Detects persistent steps in mean semi-major axis (burn: raise / lowering) and in
inclination (plane change) on the cleaned daily series.  A maneuver is a NORMAL
event, not a fault, so these are reported as events, not "anomalies".

Method (all thresholds set a priori, not tuned on test data):
  1. per-step change  da_j = a[j+1]-a[j]  minus the satellite's own recent drift
     (median rate of the previous <=30 steps, causal)  -> residual r_j
  2. robust scale sigma_j = 1.4826*MAD of past residuals, floored at a physical
     noise floor (TLE noise) - so quiet satellites don't over-trigger
  3. flag if |r_j| > Z_THR*sigma_j  AND  |r_j| >= floor
  4. PERSISTENCE: the next obs must stay shifted (median shift >= half the jump);
     an event with <2 later observations is reported as 'unconfirmed'
  5. flags within 2 steps are merged into one event (multi-day burns); the reported
     change is the pre->post level shift
  6. dv: along-track  dv = da * v / (2a);  plane change  dv ~ v * di(rad)

LAG: TLE-based detection can only see a burn when the next element set appears -
`prev_obs_date` -> `date` brackets when it happened.
"""
import numpy as np
import pandas as pd

import orbit_physics as op
from forecast_data import day_num

Z_THR = 6.0
WARMUP_STEPS = 10
PAST_STEPS = 30
PERSIST_OBS = 3
A_FLOOR_FRAC = 4e-5          # noise floor on a: 4e-5*a  (~0.28 km LEO, ~1.7 km GEO)
INC_FLOOR_DEG = {"LEO": 0.003, "MEO": 0.003, "GEO": 0.01}


def _scan(t, x, floor, label, a_for_dv, z_thr=Z_THR):
    """Return list of raw events on one series x(t)."""
    n = len(x)
    dt = np.diff(t).astype(float)
    dx = np.diff(x)
    rate = dx / dt
    flagged = []
    for j in range(WARMUP_STEPS, n - 1):
        lo = max(0, j - PAST_STEPS)
        past_rate = rate[lo:j]
        med = np.median(past_rate)
        past_res = dx[lo:j] - med * dt[lo:j]
        sigma = max(1.4826 * np.median(np.abs(past_res - np.median(past_res))), floor / z_thr)
        r = dx[j] - med * dt[j]
        if abs(r) > z_thr * sigma and abs(r) >= floor:
            flagged.append((j, r, med, sigma))
    # merge flags within 2 steps
    groups, cur = [], []
    for f in flagged:
        if cur and f[0] - cur[-1][0] > 2:
            groups.append(cur)
            cur = []
        cur.append(f)
    if cur:
        groups.append(cur)

    events = []
    for g in groups:
        j0, jl = g[0][0], g[-1][0]
        med = g[0][2]
        pre_idx = max(0, j0 - 2)
        pre_t, pre_x = t[pre_idx:j0 + 1], x[pre_idx:j0 + 1]
        post_sl = slice(jl + 1, jl + 1 + PERSIST_OBS)
        post_t, post_x = t[post_sl], x[post_sl]
        if len(post_x) < 2:
            shift, confirmed = g[-1][1], False
            note = "unconfirmed (awaiting later element sets)"
        else:
            expected = x[j0] + med * (post_t - t[j0])
            shift = float(np.median(post_x - expected))
            net_jump = sum(f[1] for f in g)
            confirmed = (
                shift != 0.0
                and abs(net_jump) >= floor
                and abs(shift) >= 0.5 * floor
                and np.sign(shift) == np.sign(net_jump)
                and abs(shift) >= 0.5 * abs(net_jump)
            )
            note = "" if confirmed else "rejected: did not persist"
        if len(post_x) >= 2 and not confirmed:
            continue                                   # transient spike, not an event
        events.append(dict(kind=label, j=j0, shift=float(shift), z=float(abs(g[0][1]) / g[0][3]),
                           confirmed=bool(confirmed), note=note))
    return events


def detect_events(daily, regime="LEO", z_thr=Z_THR):
    d = daily.sort_values("date").reset_index(drop=True)
    if len(d) < WARMUP_STEPS + 5:
        return []
    t = day_num(d["date"]).astype(float)
    a = d["a_km"].values.astype(float)
    inc = d["inc_deg"].values.astype(float)
    dates = pd.to_datetime(d["date"]).dt.date.astype(str).values
    out = []
    a_floor = A_FLOOR_FRAC * float(np.median(a))
    for ev in _scan(t, a, a_floor, "orbit raise" , None, z_thr):
        da = ev["shift"]
        ev["kind"] = "orbit raise" if da > 0 else "orbit lowering"
        j = ev["j"]
        ev.update(date=dates[j + 1], prev_obs_date=dates[j], delta_a_km=da, delta_inc_deg=0.0,
                  dv_ms=float(abs(op.dv_from_da_ms(a[j], da))))
        out.append(ev)
    for ev in _scan(t, inc, INC_FLOOR_DEG.get(regime, 0.003), "inclination change", None, z_thr):
        j = ev["j"]
        v = float(op.circ_speed_ms(a[j]))
        ev.update(date=dates[j + 1], prev_obs_date=dates[j], delta_a_km=0.0, delta_inc_deg=ev["shift"],
                  dv_ms=float(v * np.radians(abs(ev["shift"]))))
        out.append(ev)
    out.sort(key=lambda e: e["j"])
    for e in out:
        e.pop("j", None)
        e.pop("shift", None)
    return out
