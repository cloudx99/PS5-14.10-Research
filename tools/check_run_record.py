#!/usr/bin/env python3
"""Admissibility checker for console run records (retest matrix R1-R5).

A run record is one JSON object describing one probe run. Exit 0 = accept,
1 = reject with reasons, 2 = usage or unreadable record.

Usage:
    python tools/check_run_record.py results/<probe>.record.json
    python tools/check_run_record.py --self-check

Rules enforced (docs/RETEST_MATRIX_14_10.md):
- every evidence field is present and non-empty;
- the firmware banner is 14.10;
- the log exists, matches its SHA-256, and contains the completion marker
  (a missing marker is INCOMPLETE, never proof of a crash);
- the witness is a kernel witness: never a return code, timing, FIRE,
  errno, a same-getter readback or a bare crash;
- level >= L1 needs a kernel witness; Oracle A needs its controls; L4 needs
  the full control set;
- a measured [M] grade needs source and log hashes.
"""

import hashlib
import json
import pathlib
import sys

FIELDS = ["claim", "probe", "source_sha256", "firmware", "captured_at", "log",
          "log_sha256", "completion_marker", "console_event", "boot_mapping",
          "witness", "witness_detail", "grade", "level"]
# P0 F1-F5 + C2: these are never kernel results.
NON_WITNESS = {"rv", "fire", "no_nope", "errno", "timing", "readback", "crash"}
KERNEL_WITNESS = {"oracle_a", "kread", "kwrite", "overlap_bytes", "panic"}
ORACLE_A_CONTROLS = {"paired", "benign", "dead_call", "no_trigger"}
L4_CONTROLS = ORACLE_A_CONTROLS | {"wrong_value", "unmapped_va", "restore_verified"}
CONSOLE_EVENTS = {"none", "loader_down", "rebooting"}
GRADES = {"M", "R", "I", "S", "X"}


def check(record, root=pathlib.Path(".")):
    """Return the rejection reasons for one record; [] means admissible."""
    bad = [f"missing {field}" for field in FIELDS
           if record.get(field) in (None, "")]

    if record.get("firmware") != "14.10":
        bad.append("firmware is not 14.10")
    if record.get("console_event") not in CONSOLE_EVENTS:
        bad.append(f"console_event must be one of {sorted(CONSOLE_EVENTS)}")
    if not isinstance(record.get("boot_mapping"), dict) or not record["boot_mapping"]:
        bad.append("boot_mapping must be a non-empty mapping of beacons")
    if record.get("grade") not in GRADES:
        bad.append(f"grade must be one of {sorted(GRADES)}")

    log_name = record.get("log")
    log = root / log_name if isinstance(log_name, str) else None
    if log is None or not log.is_file():
        bad.append(f"log missing: {log if log is not None else log_name}")
    else:
        if hashlib.sha256(log.read_bytes()).hexdigest() != record.get("log_sha256"):
            bad.append("log hash mismatch")
        marker = record.get("completion_marker")
        if not isinstance(marker, str) or marker not in log.read_text(errors="replace"):
            bad.append("completion marker absent: INCOMPLETE, not a crash")

    witness = record.get("witness")
    if witness in NON_WITNESS:
        bad.append(f"{witness} is not a kernel witness")

    try:
        level = int(record.get("level"))
    except (TypeError, ValueError):
        bad.append("level is not an integer")
        level = 0
    if not 0 <= level <= 4:
        bad.append("level outside L0-L4")
    if level >= 1 and witness not in KERNEL_WITNESS:
        bad.append("level >= L1 needs a kernel witness")

    controls = record.get("controls") or []
    if not isinstance(controls, list):
        bad.append("controls must be a list")
        controls = []
    controls = set(controls)
    if witness == "oracle_a" and not ORACLE_A_CONTROLS <= controls:
        bad.append(f"Oracle A needs controls {sorted(ORACLE_A_CONTROLS)}")
    if level == 4 and not L4_CONTROLS <= controls:
        bad.append(f"L4 needs controls {sorted(L4_CONTROLS)}")

    if record.get("grade") == "M" and not (record.get("source_sha256")
                                          and record.get("log_sha256")):
        bad.append("measured grade needs source and log hashes")
    return bad


def self_check():
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        (root / "x.log").write_text("BOOT 14.10\nR12: ret=60 canary=OK\nCOMPLETE\n")
        good = {"claim": "RT-15", "probe": "941b", "source_sha256": "a" * 64,
                "firmware": "14.10", "captured_at": "2026-12-14T00:00:00Z",
                "log": "x.log",
                "log_sha256": hashlib.sha256((root / "x.log").read_bytes()).hexdigest(),
                "completion_marker": "COMPLETE", "console_event": "none",
                "boot_mapping": {"T389": "0x100000000", "frame_base": "0x16f000010"},
                "witness": "kread", "witness_detail": "fixture", "grade": "M",
                "level": 2, "controls": ["paired", "benign"]}
        reasons = check(good, root)
        assert reasons == [], reasons
        planted = [("firmware", "13.60"), ("witness", "rv"),
                   ("completion_marker", "NEVER")]
        for field, value in planted:
            assert check({**good, field: value}, root), f"planted {field}={value} passed"
    print(f"self-check OK: good accepted, {len(planted)} planted bad records rejected")
    return 0


def main(argv):
    if "--self-check" in argv:
        return self_check()
    if len(argv) != 2:
        print("usage: check_run_record.py <record.json> | --self-check", file=sys.stderr)
        return 2
    try:
        record = json.loads(pathlib.Path(argv[1]).read_text())
    except (OSError, json.JSONDecodeError) as exc:
        print(f"cannot read record: {exc}", file=sys.stderr)
        return 2
    if not isinstance(record, dict):
        print("REJECT: record is not a JSON object")
        return 1
    reasons = check(record)
    for reason in reasons:
        print(f"REJECT: {reason}")
    if reasons:
        return 1
    print("ACCEPT")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
