#!/usr/bin/env python3
"""Writes vendor/holidays/: public holidays and observances per country and region, for years FROM..TO.

The source is the MIT-licensed Python package "holidays" (https://github.com/vacanza/holidays), used only here, at build
time: the site ships the dates it works out, never the package. To regenerate:

    python3 -m venv /tmp/h && /tmp/h/bin/pip install holidays==0.111 && /tmp/h/bin/python tools/holidays/generate.py

Use the version named in vendor/holidays/index.js first: an unchanged generator then writes the same bytes, so a diff
shows only what you meant to change. fixes.py holds what official sources say differently.

Each country is one small classic script that registers itself in window.holidayPacks (no module, so it also loads in an
offline copy). A day's entries are "MMDD<category><name index>[~]", joined by spaces:
    category  p public, f a day off in practice, b bank holiday, o observance or optional day,
              w a holiday named on its date that is no day off: worked this year (Ukraine under martial law, 5 May in the
                Netherlands), or its day off has moved to a weekday (Anzac Day on a Sunday)
    ~         the date is an estimate (it depends on a moon sighting that has not happened yet)
Regions are stored as what they add to and drop from the country's list. The index gives each country's names of regions
(s), its language (l), and its first and last complete year (y) where that is not the whole range.
"""
import importlib.metadata
import inspect
import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

import holidays
from holidays.holiday_base import HOLIDAY_NAME_DELIMITER as SEP, HolidayBase
from holidays.observed_holiday_base import ObservedHolidayBase

import fixes

FROM, TO = 2024, 2040
OUT = Path(__file__).resolve().parents[2] / "vendor" / "holidays"
CATS = {"public": "p", "de_facto": "f", "bank": "b", "optional": "o", "half_day": "o", "unofficial": "o",
        "catholic": "o", "chinese": "o", "christian": "o", "hebrew": "o", "hindu": "o", "islamic": "o",
        "mandarin": "o", "sinhala": "o", "buddhist": "o", "carnival": "o", "orthodox": "o", "protestant": "o",
        "albanian": "o", "armenian": "o", "bosnian": "o", "roma": "o", "sabian": "o", "serbian": "o", "turkish": "o",
        "vlach": "o", "yazidi": "o"}
SKIP = {"government", "school", "armed_forces", "workday", "optional_women"}
# Where the package's categories are not what a calendar means by a holiday (checked against official lists):
PROMOTE = {"HK": {"optional": "p", "public": "w"}}   # "general holidays", the government's own list: see fixes.hong_kong
FEDERAL = {"CA": "government"}        # without a province, Canada shows its federal holidays (Thanksgiving, Victoria Day …)
RANK = {"p": 0, "f": 1, "b": 2, "o": 3, "w": 4}


def keep_order(self, key, value):
    """Same-day names stay in the order they were added, so two languages of one calendar line up name by name."""
    names = self[key].split(SEP) if key in self else []
    for part in value.split(SEP):
        if part not in names:
            names.append(part)
    dict.__setitem__(self, self.__keytransform__(key), SEP.join(names))


HolidayBase.__setitem__ = keep_order


def note_moved(method):
    """Keeps the real date of a holiday whose day off moves from a weekend to a later weekday, or falls away: the package
    drops that date. self.moved: [(date, names, new date or None)]."""
    def wrapper(self, dt=None, *args, **kwargs):
        names = dict.get(self, dt) if isinstance(dt, date) else None   # Montserrat hands over (month, day)
        result = method(self, dt, *args, **kwargs)
        rule, to = kwargs.get("rule") or self._observed_rule, result[1]
        if names and (to is None or (to > dt and not dict.__contains__(self, dt))) and set(rule) <= {5, 6} and dt.weekday() in rule:
            self.__dict__.setdefault("moved", []).append((dt, names.split(SEP), to))
        return result
    return wrapper


ObservedHolidayBase._move_holiday = note_moved(ObservedHolidayBase._move_holiday)
ObservedHolidayBase._add_observed = note_moved(ObservedHolidayBase._add_observed)


def calendar(cc, subdiv, category, language):
    return holidays.country_holidays(cc, subdiv=subdiv, years=range(FROM, TO + 1), categories=(category,),
                                     language=language)


def clean(en, local):
    estimated = "estimated" in en.lower()
    if estimated:
        en = re.sub(r"\s*\(estimated\)", "", en).replace(", estimated)", ")")
        if local:
            local = re.sub(r"\s*\([^()]*\)\s*$", "", local)
    return en.strip(), (local or "").strip(), estimated


def real_days(cc, subdiv, first, second, out):
    """A moved holiday keeps its name on its own date (w), and the weekday says that it stands in for it."""
    local_names = {(day, i): name for day, names, _ in getattr(second, "moved", ()) for i, name in enumerate(names)}
    for day, names, to in getattr(first, "moved", ()):
        for i, en in enumerate(names):
            if cc in fixes.BRIDGES or en in first.get(day, "").split(SEP):
                continue
            en, local, estimated = clean(en, local_names.get((day, i), ""))
            pair = fixes.rename(cc, subdiv, en, "" if local == en else local)
            out.setdefault((day, *pair), ("w", estimated))
            if to and (to, *pair) in out:
                out[(to, f"{pair[0]} (observed)", pair[1])] = out.pop((to, *pair))


def entries(cc, subdiv, cls, unknown):
    """{(date, en, local): (category letter, estimated)} of one country or region."""
    supported = cls.supported_languages or ()
    # the country's own English (Labour Day, Ching Ming Festival) where the package has it
    english = next((x for x in supported if x.startswith("en_") and x != "en_US"), "en_US" if "en_US" in supported else None)
    own = cls.default_language if cls.default_language and not str(cls.default_language).startswith("en") else None
    out = {}
    for category in cls.supported_categories:
        federal = subdiv is None and FEDERAL.get(cc) == category
        if category in SKIP and not federal:
            continue
        letter = "p" if federal else PROMOTE.get(cc, {}).get(category) or CATS.get(category)
        if not letter:
            unknown.add(category)
            continue
        first = calendar(cc, subdiv, category, english)
        second = calendar(cc, subdiv, category, own) if own and english else None
        for day, joined in first.items():
            ens = joined.split(SEP)
            locs = second.get(day, "").split(SEP) if second is not None else []
            if len(locs) != len(ens):
                locs = [""] * len(ens)
            for en, local in zip(ens, locs):
                en, local, estimated = clean(en, local)
                pair = fixes.rename(cc, subdiv, en, "" if local == en else local)
                if pair is None:
                    continue
                key = (day, *pair)
                if key not in out or RANK[letter] < RANK[out[key][0]]:
                    out[key] = (letter, estimated)
        real_days(cc, subdiv, first, second, out)
    if "workday" in cls.supported_categories:
        off = {day.year for (day, _, _), (letter, _) in out.items() if letter == "p"}
        for day, joined in calendar(cc, subdiv, "workday", english).items():
            if day.year in off:
                continue
            for en in joined.split(SEP):
                en, local, estimated = clean(en, "")
                out.setdefault((day, en, ""), ("w", estimated))
    fixes.correct(cc, subdiv, out)
    return out


def days_off(rows):
    return {day for (day, _, _), (letter, _) in rows.items() if letter == "p"}


def everywhere(national, regions):
    """A day every region keeps is the country's day, though the package lists it region by region (Australia's
    substitute days for a weekend Christmas)."""
    if not regions:
        return
    common = set.intersection(*map(days_off, regions.values())) - days_off(national)
    for key, value in next(iter(regions.values())).items():
        if key[0] in common and value[0] == "p":
            national[key] = value


def mostly(national, regions):
    """For the countries in fixes.MOST: a holiday more than half the regions keep, in most years, is in the country's list
    every year (two Swiss cantons skip 26 December when it makes a long weekend). A city (Stadt Zurich) has no vote."""
    voters = [rows for code, rows in regions.items() if len(code) <= 3]
    votes = {}   # name -> year -> {row: how many keep it}
    for rows in voters:
        for key, (letter, _) in rows.items():
            if letter == "p":
                votes.setdefault(key[1:], {}).setdefault(key[0].year, Counter())[key] += 1
    for years in votes.values():
        top = [count.most_common(1)[0] for count in years.values()]
        if sum(n > len(voters) / 2 for _, n in top) > (TO - FROM + 1) / 2:
            for key, _ in top:
                national.setdefault(key, ("p", False))


def complete(rows):
    """[first, last] year with the country's whole list, [] when it has none. The package knows some calendars only up to
    a year (Hindu dates to 2035, Sri Lanka's Poya days to 2027), and then goes on with the holidays it can work out. So
    the last year is the one after which a holiday that was there every year is there no more."""
    if not rows:
        return []
    seen = {}
    for (day, en, _), (letter, _) in rows.items():
        seen.setdefault((en.removesuffix(" (observed)"), letter), set()).add(day.year)
    ends = [max(years) for years in seen.values()
            if min(years) <= FROM + 1 and max(years) < TO - 1 and len(years) >= max(4, 0.7 * (max(years) - FROM + 1))]
    return [FROM, min(ends, default=TO)]


def pack(rows, names, index):
    """rows: {key: (letter, estimated)} -> {year: "MMDDp3 MMDDo4~"}; names are collected into the shared list."""
    years = {}
    for (day, en, local), (letter, estimated) in sorted(rows.items(), key=lambda r: (r[0][0], RANK[r[1][0]], r[0][1])):
        pair = (en, local)
        if pair not in index:
            index[pair] = len(names)
            names.append([en, local] if local else [en])
        years.setdefault(day.year, []).append(f"{day:%m%d}{letter}{index[pair]}{'~' if estimated else ''}")
    return {str(y): " ".join(v) for y, v in years.items()}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = OUT / "data"
    data.mkdir(exist_ok=True)
    version = importlib.metadata.version("holidays")
    head = f"/* Holiday dates {FROM}-{TO}, worked out by the MIT-licensed 'holidays' package {version}: see ../LICENSE. Generated. */\n"
    countries, unknown, failed = {}, set(), []
    only = sys.argv[1:]
    for cc in sorted(holidays.list_supported_countries(include_aliases=False)):
        if only and cc not in only:
            continue
        try:
            cls = holidays.country_holidays(cc).__class__
            national = entries(cc, None, cls, unknown)
            locals_ = {subdiv: entries(cc, subdiv, cls, unknown) for subdiv in cls.subdivisions or ()
                       if subdiv not in fixes.SCHOOL_ONLY.get(cc, ())}
            everywhere(national, locals_)
            if cc in fixes.MOST:
                mostly(national, locals_)
            names, index = [], {}
            out = {"d": pack(national, names, index)}
            aliases = {}
            for alias, code in (getattr(cls, "subdivisions_aliases", {}) or {}).items():
                aliases.setdefault(code, alias)
            regions, labels = {}, {}
            for subdiv, local in locals_.items():
                add = {k: v for k, v in local.items() if national.get(k) != v}
                drop = {k: v for k, v in national.items() if k not in local}
                labels[subdiv] = fixes.LABELS.get(cc, {}).get(subdiv) or aliases.get(subdiv, subdiv)
                delta = {}
                if add:
                    delta["a"] = pack(add, names, index)
                if drop:
                    delta["r"] = pack(drop, names, index)
                if delta:
                    regions[subdiv] = delta
            out["n"] = names
            if regions:
                out["s"] = regions
            body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
            (data / f"{cc}.js").write_text(
                head + f'(self.holidayPacks = self.holidayPacks || {{}})["{cc}"] = {body};\n', encoding="utf-8")
            own = cls.default_language or ""
            countries[cc] = {"l": "" if str(own).startswith("en") else own}
            years = complete(national)
            if years != [FROM, TO]:
                countries[cc]["y"] = years
                print(f"{cc}: complete for {years or 'no year'}")
            if labels:
                countries[cc]["s"] = labels
        except Exception as error:  # a country the package cannot work out is left out and reported
            failed.append(f"{cc}: {type(error).__name__}: {error}")
    if not only:
        meta = {"from": FROM, "to": TO, "version": version, "countries": countries}
        (OUT / "index.js").write_text(
            head + "self.holidayIndex = " + json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + ";\n",
            encoding="utf-8")
        licence = next((p for p in importlib.metadata.files("holidays") if Path(str(p)).name == "LICENSE"), None)
        if licence:
            (OUT / "LICENSE").write_text(Path(licence.locate()).read_text(encoding="utf-8"), encoding="utf-8")
    print(f"{len(countries)} countries written to {OUT}")
    if unknown:
        print("categories not mapped:", sorted(unknown))
    if failed:
        print("failed:", *failed, sep="\n  ")


if __name__ == "__main__":
    main()
