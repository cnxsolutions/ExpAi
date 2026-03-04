"""
Module 5 — Extraction Time Window (Regex only — YAGNI)
Input: instructions string
Output: (start_time, end_time) as time objects

No LLM — simple regex covers 90% of cases.
"""

import re
from datetime import time


# Default business hours
DEFAULT_START = time(8, 0)
DEFAULT_END = time(18, 0)

# Regex patterns (case-insensitive)
_PAS_AVANT = re.compile(r"pas avant\s+(\d{1,2})h", re.IGNORECASE)
_AVANT = re.compile(r"(?<!\bpas )\bavant\s+(\d{1,2})h", re.IGNORECASE)
_APRES = re.compile(r"apr[eè]s\s+(\d{1,2})h", re.IGNORECASE)
_ENTRE = re.compile(r"entre\s+(\d{1,2})h\s+et\s+(\d{1,2})h", re.IGNORECASE)
_DE_A = re.compile(r"de\s+(\d{1,2})h\s+[àa]\s+(\d{1,2})h", re.IGNORECASE)


def extract_time_window(instructions: str) -> tuple[time, time]:
    """
    Parses instructions text to extract delivery time window.
    
    Supported patterns:
        "pas avant 15h"       → start=15:00, end=18:00
        "avant 12h"           → start=08:00, end=12:00
        "après 10h"           → start=10:00, end=18:00
        "entre 9h et 17h"     → start=09:00, end=17:00
        "de 10h à 14h"        → start=10:00, end=14:00
        (no match)            → start=08:00, end=18:00
    
    Returns:
        Tuple (start_time, end_time)
    """
    if not instructions:
        return DEFAULT_START, DEFAULT_END

    # Priority: explicit range first
    m = _ENTRE.search(instructions) or _DE_A.search(instructions)
    if m:
        return time(int(m.group(1)), 0), time(int(m.group(2)), 0)

    start, end = DEFAULT_START, DEFAULT_END

    m = _PAS_AVANT.search(instructions)
    if m:
        start = time(int(m.group(1)), 0)

    m = _AVANT.search(instructions)
    if m:
        end = time(int(m.group(1)), 0)

    m = _APRES.search(instructions)
    if m:
        start = time(int(m.group(1)), 0)

    return start, end
