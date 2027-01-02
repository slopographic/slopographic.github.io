#!/usr/bin/env python3
"""Writes tests/node/fixtures/calendar-oracle.json: what OTHER libraries say the dates are, for the calendar tests to
check the site's own arithmetic against. None of the site's code is used here.

    python3 -m venv /tmp/o && /tmp/o/bin/pip install python-dateutil ephem pyluach hijridate persiantools lunar_python
    /tmp/o/bin/python tools/holidays/oracle.py

Sources: Python's datetime (weekdays, ISO weeks), dateutil (both Easters), PyEphem (moon phases, equinoxes and
solstices, as dates in UTC), pyluach (Hebrew dates), hijridate (Umm al-Qura), persiantools (Persian New Year) and
lunar_python (Chinese months) and zoneinfo (the days the clocks change).
"""
import datetime as dt
import json
from pathlib import Path
from zoneinfo import ZoneInfo

import ephem
from dateutil.easter import EASTER_ORTHODOX, EASTER_WESTERN, easter
from hijridate import Hijri
from lunar_python import Lunar, Solar
from persiantools.jdatetime import JalaliDate
from pyluach import dates as hebrew

OUT = Path(__file__).resolve().parents[2] / "tests" / "node" / "fixtures" / "calendar-oracle.json"
FIRST, LAST = 2024, 2040


def weeks():
    """Per year: weekday of 1 January (0 Sunday), days, ISO week of 1 January and of 31 December, and every month's
    first weekday and length."""
    out = {}
    for y in range(1900, 2101):
        a, b = dt.date(y, 1, 1), dt.date(y, 12, 31)
        months = []
        for m in range(1, 13):
            first = dt.date(y, m, 1)
            after = dt.date(y + (m == 12), m % 12 + 1, 1)
            months.append([(first.weekday() + 1) % 7, (after - first).days])
        out[y] = [(a.weekday() + 1) % 7, (b - a).days + 1, a.isocalendar()[1], b.isocalendar()[1], months]
    return out


def moon():
    """Every new (0), first-quarter (1), full (2) and last-quarter (3) moon, as UTC dates."""
    steps = [(ephem.next_new_moon, 0), (ephem.next_first_quarter_moon, 1), (ephem.next_full_moon, 2), (ephem.next_last_quarter_moon, 3)]
    found = []
    for step, phase in steps:
        at = ephem.Date(f"{FIRST}/1/1")
        while True:
            at = step(at)
            day = at.datetime()
            if day.year > LAST:
                break
            found.append((day.strftime("%Y-%m-%d"), phase))
            at = ephem.Date(at + 1)
    return " ".join(f"{d}:{p}" for d, p in sorted(found))


def seasons():
    out = []
    for y in range(FIRST, LAST + 1):
        for step, when in ((ephem.next_equinox, f"{y}/1/1"), (ephem.next_solstice, f"{y}/4/1"), (ephem.next_equinox, f"{y}/7/1"), (ephem.next_solstice, f"{y}/10/1")):
            out.append(step(ephem.Date(when)).datetime().strftime("%Y-%m-%d"))
    return out


def jewish():
    """1 and 10 Tishri, 15 Nisan, 6 Sivan, 25 Kislev and 14 Adar (Adar II in a leap year), by Gregorian year."""
    out = {}
    for y in range(FIRST, LAST + 1):
        days = {}
        for name, month, day in (("Rosh Hashanah", 7, 1), ("Yom Kippur", 7, 10), ("Passover", 1, 15), ("Shavuot", 3, 6), ("Hanukkah begins", 9, 25), ("Purim", 12, 14)):
            for hy in (y + 3760, y + 3761):
                m = month
                if name == "Purim" and hebrew.HebrewDate(hy, 1, 1).year and is_leap(hy):
                    m = 13
                date = hebrew.HebrewDate(hy, m, day).to_pydate()
                if date.year == y:
                    days[name] = date.isoformat()
        out[y] = days
    return out


def is_leap(hy):
    return (7 * hy + 1) % 19 < 7


def islamic_months():
    """The first day of every Umm al-Qura month, with its number."""
    out = []
    for hy in range(1445, 1465):
        for month in range(1, 13):
            g = Hijri(hy, month, 1).to_gregorian()
            if FIRST <= g.year <= LAST:
                out.append(f"{g.year:04d}-{g.month:02d}-{g.day:02d}:{month}")
    return " ".join(out)


def islamic():
    """1 Muharram, 1 Ramadan, 1 Shawwal and 10 Dhu al-Hijjah of the Umm al-Qura calendar, by Gregorian year."""
    out = {y: [] for y in range(FIRST, LAST + 1)}
    for hy in range(1445, 1464):
        for name, month, day in (("Islamic New Year", 1, 1), ("Ramadan begins", 9, 1), ("Eid al-Fitr", 10, 1), ("Eid al-Adha", 12, 10)):
            g = Hijri(hy, month, day).to_gregorian()
            if FIRST <= g.year <= LAST:
                out[g.year].append([name, f"{g.year:04d}-{g.month:02d}-{g.day:02d}"])
    return out


def persian():
    return {y: JalaliDate(y - 621, 1, 1).to_gregorian().isoformat() for y in range(FIRST, LAST + 1)}


def chinese():
    """The first day of every Chinese month, with its number (negative for a leap month)."""
    out = []
    day = dt.date(FIRST, 1, 1)
    while day <= dt.date(LAST, 12, 31):
        lunar = Solar.fromYmd(day.year, day.month, day.day).getLunar()
        if lunar.getDay() == 1:
            out.append(f"{day.isoformat()}:{lunar.getMonth()}")
        day += dt.timedelta(days=1)
    return " ".join(out)


def clocks():
    """The days the clocks change, "+" forward and "-" back, for one zone of each kind of summer time."""
    out = {}
    for region, zone in (("SE", "Europe/Stockholm"), ("GB", "Europe/London"), ("FI", "Europe/Helsinki"), ("US", "America/New_York"), ("AU", "Australia/Sydney"), ("NZ", "Pacific/Auckland")):
        found, day = [], dt.date(FIRST, 1, 1)
        offset = lambda d: dt.datetime(d.year, d.month, d.day, 12, tzinfo=dt.timezone.utc).astimezone(ZoneInfo(zone)).utcoffset()
        before = offset(day - dt.timedelta(days=1))
        while day <= dt.date(LAST, 12, 31):
            now = offset(day)
            if now != before:
                found.append(f"{day.isoformat()}{'+' if now > before else '-'}")
            before, day = now, day + dt.timedelta(days=1)
        out[region] = " ".join(found)
    return out


def main():
    data = {
        "note": "Generated by tools/holidays/oracle.py from other libraries; not from the site's code.",
        "weeks": weeks(),
        "easter": {y: [easter(y, EASTER_WESTERN).isoformat(), easter(y, EASTER_ORTHODOX).isoformat()] for y in range(1900, 2100)},
        "moon": moon(),
        "seasons": seasons(),
        "jewish": jewish(),
        "islamic": islamic(),
        "islamicMonths": islamic_months(),
        "persian": persian(),
        "chinese": chinese(),
        "clocks": clocks(),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
