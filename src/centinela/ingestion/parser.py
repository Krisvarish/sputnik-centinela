"""
Multi-format file parser for TLE files, ephemeris CSVs, and GP records.
"""
import io
import re
from typing import Any, Dict, List, Tuple
import pandas as pd

from centinela.orbital.physics import tle_checksum, parse_bstar, parse_tle


def parse_tle_file_content(content_str: str) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Parses a multi-record TLE file content (2-line or 3-line format).
    Returns (list_of_parsed_records, list_of_errors).
    """
    content_str = content_str.lstrip("\ufeff")
    lines = [l.strip() for l in content_str.splitlines() if l.strip()]
    records = []
    errors = []

    i = 0
    current_name = None

    while i < len(lines):
        line = lines[i]

        if not line.startswith("1 ") and not line.startswith("2 "):
            current_name = line
            i += 1
            continue

        if line.startswith("1 "):
            if i + 1 < len(lines) and lines[i + 1].startswith("2 "):
                l1 = line
                l2 = lines[i + 1]
                i += 2

                parsed = parse_tle(l1, l2, current_name)
                if not parsed.get("valid"):
                    errors.append(f"TLE parse error at line {i-1}: {parsed.get('error')}")
                    current_name = None
                    continue

                # Build record dict compatible with build_series
                try:
                    # Parse TLE epoch format (e.g. 24089.41289124 -> 2024, day 89.41289124)
                    epoch_str = parsed["epoch"]
                    year_prefix = int(epoch_str[:2])
                    full_year = 2000 + year_prefix if year_prefix < 57 else 1900 + year_prefix
                    day_of_year = float(epoch_str[2:])
                    epoch_dt = pd.Timestamp(f"{full_year}-01-01", tz="UTC") + pd.Timedelta(days=day_of_year - 1)

                    rec = {
                        "norad_id": parsed["norad_id"],
                        "name": parsed["name"],
                        "intl_designator": parsed["intl_designator"],
                        "datetime": epoch_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        "inclination": parsed["inc_deg"],
                        "raan": parsed["raan_deg"],
                        "eccentricity": parsed["ecc"],
                        "arg_perigee": parsed["argp_deg"],
                        "mean_anomaly": parsed["mean_anomaly_deg"],
                        "mean_motion": parsed["mean_motion_rev_day"],
                        "first_derivative": 0.0,
                        "bstar_drag": parsed["bstar"],
                        "raw_line1": l1,
                        "raw_line2": l2,
                    }
                    records.append(rec)
                except Exception as ex:
                    errors.append(f"Epoch parsing exception at line {i-1}: {str(ex)}")

                current_name = None
            else:
                errors.append(f"Malformed TLE: Line 1 without matching Line 2 at index {i}")
                current_name = None
                i += 1
        else:
            errors.append(f"Unexpected TLE line format at index {i}: {line[:20]}")
            current_name = None
            i += 1

    return records, errors


def parse_csv_file_content(content_str: str) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Parses a CSV file containing historical orbital states or Space-Track GP exports.

    Reference Frame & Coordinate Conventions:
    - Default Reference Frame: TEME (True Equator, Mean Equinox) conforming to SGP4 Brouwer/Kozai conventions.
    - Time System: UTC.
    - Physical Bounds Enforced:
        * datetime: valid ISO or parseable timestamp.
        * mean_motion: 0.1 <= n <= 25.0 rev/day (positive, non-zero, within physical Earth orbits).
        * eccentricity: 0.0 <= e < 1.0 (closed elliptic/circular orbits only; hyperbolic e>=1 rejected).
        * inclination: 0.0 <= i <= 180.0 degrees.
    """
    if not content_str or not content_str.strip():
        return [], ["CSV file is empty"]

    errors = []
    try:
        df = pd.read_csv(io.StringIO(content_str))
    except Exception as e:
        return [], [f"Failed to parse CSV: {str(e)}"]

    if df.empty:
        return [], ["CSV file is empty"]

    # Normalize column names to lowercase stripped
    df.columns = [str(c).strip().lower() for c in df.columns]

    # Map possible column aliases
    aliases = {
        "epoch": "datetime",
        "timestamp": "datetime",
        "date": "datetime",
        "norad_cat_id": "norad_id",
        "object_id": "intl_designator",
        "object_name": "name",
        "inc": "inclination",
        "ecc": "eccentricity",
        "ra_of_asc_node": "raan",
        "node": "raan",
        "arg_of_pericenter": "arg_perigee",
        "omega": "arg_perigee",
        "mm": "mean_motion",
        "n": "mean_motion",
        "bstar": "bstar_drag",
        "mean_motion_dot": "first_derivative",
        "ndot": "first_derivative",
    }
    df = df.rename(columns=aliases)

    required = ["datetime", "inclination", "eccentricity", "mean_motion"]
    missing = [c for c in required if c not in df.columns]
    if missing:
        return [], [f"CSV missing mandatory columns: {missing}"]

    for col in ["raan", "arg_perigee", "mean_anomaly", "first_derivative", "bstar_drag"]:
        if col not in df.columns:
            df[col] = 0.0

    # Validate numeric types and physical bounds
    total_rows = len(df)
    valid_rows = []
    for idx, row in df.iterrows():
        row_num = idx + 2  # 1-based index including header
        try:
            # Datetime check
            dt = pd.to_datetime(row["datetime"], errors="coerce", utc=True)
            if pd.isna(dt):
                errors.append(f"Row {row_num}: Invalid or unparseable datetime '{row['datetime']}'")
                continue

            n = float(row["mean_motion"])
            e = float(row["eccentricity"])
            inc = float(row["inclination"])

            if not (0.1 <= n <= 25.0):
                errors.append(f"Row {row_num}: Unphysical mean motion {n} rev/day (must be between 0.1 and 25.0)")
                continue

            if not (0.0 <= e < 1.0):
                errors.append(f"Row {row_num}: Unphysical eccentricity {e} (must be in range [0.0, 1.0) for closed orbit)")
                continue

            if not (0.0 <= inc <= 180.0):
                errors.append(f"Row {row_num}: Unphysical inclination {inc} deg (must be in range [0.0, 180.0])")
                continue

            row_dict = row.to_dict()
            row_dict["datetime"] = dt.strftime("%Y-%m-%d %H:%M:%S")
            row_dict["mean_motion"] = n
            row_dict["eccentricity"] = e
            row_dict["inclination"] = inc
            valid_rows.append(row_dict)
        except (ValueError, TypeError) as ex:
            errors.append(f"Row {row_num}: Non-numeric orbital element: {ex}")
            continue

    if not valid_rows and total_rows > 0:
        return [], errors

    return valid_rows, errors


def detect_and_parse_file(
    content_bytes: bytes,
    declared_format: str = "auto"
) -> Tuple[List[Dict[str, Any]], str, List[str]]:
    """
    Detect format (TLE vs CSV) and parse into uniform observation records.
    Returns (records, detected_format, errors).
    """
    text = content_bytes.decode("utf-8-sig", errors="replace").strip()
    if not text:
        fallback_fmt = declared_format if declared_format in ("tle", "csv") else "tle"
        return [], fallback_fmt, ["Uploaded file is empty"]

    non_empty_lines = [l.strip() for l in text.splitlines() if l.strip()]
    has_tle_pair = any(
        non_empty_lines[idx].startswith("1 ") and non_empty_lines[idx + 1].startswith("2 ")
        for idx in range(len(non_empty_lines) - 1)
    )
    first_line = non_empty_lines[0] if non_empty_lines else ""

    if declared_format == "csv" or (
        declared_format == "auto"
        and not has_tle_pair
        and ("," in first_line or "epoch" in text.lower()[:200])
    ):
        recs, errs = parse_csv_file_content(text)
        return recs, "csv", errs
    else:
        recs, errs = parse_tle_file_content(text)
        return recs, "tle", errs
