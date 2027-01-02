"""Where the package's list is not what an official source says, or not what a wall calendar prints. Used by generate.py.

A row is {(date, English name, local name): (category letter, estimated)}: see generate.py for the letters. Each
correction names its source; tests/node/holidays-official.test.mjs pins the dates.
"""
import datetime as dt
import re

# Countries whose list for the whole country is not a real national list: it holds only what every part keeps, so a day
# most parts keep (Easter Monday in England, Wales and Northern Ireland; Good Friday in 23 of 26 cantons) was missing.
MOST = {"GB", "CH"}
# A weekend day these drop is a bridge day that is then no day at all, not a holiday whose day off went elsewhere.
BRIDGES = {"CH"}

# Region names: the package's first alias is not always the one people use, or only repeats the code.
LABELS = {
    "NO": {"50": "Trøndelag", "55": "Troms", "56": "Finnmark"},
    "FR": {"971": "Guadeloupe", "972": "Martinique", "973": "Guyane", "974": "La Réunion", "976": "Mayotte"},
    "IN": {"TS": "Telangana"},
}
# Not regions of public holidays: they differ only in school holidays, which the site does not carry.
SCHOOL_ONLY = {"FR": {"Zone A", "Zone B", "Zone C"}, "NL": {"Noord", "Midden", "Zuid"}, "AU": {"NSW Western"}}

# English names as the government writes them.
NAMES = {
    # https://www.gov.uk/bank-holidays
    "GB": {"May Day": "Early May bank holiday", "Spring Bank Holiday": "Spring bank holiday",
           "Late Summer Bank Holiday": "Summer bank holiday", "Summer Bank Holiday": "Summer bank holiday",
           "New Year Holiday": "2nd January", "Saint Patrick's Day": "St Patrick's Day",
           "Saint Andrew's Day": "St Andrew's Day",
           "Scotland's participation in the FIFA World Cup final": "World Cup bank holiday"},
    # https://www.wa.gov.au/service/employment/workplace-agreements/public-holidays-western-australia
    "AU": {"ANZAC Day": "Anzac Day"},
    # the Department of Personnel and Training's circular of holidays for 2027, annexures I and II
    "IN": {"Mahatma Gandhi's Jayanti": "Mahatma Gandhi's Birthday", "Guru Nanak's Jayanti": "Guru Nanak's Birthday",
           "Christmas": "Christmas Day"},
    # Texas Government Code 662.003
    "US": {"Confederate Memorial Day": "Confederate Heroes Day"},
}
OBSERVED = {"GB": "substitute day"}   # what "(observed)" is called
TEXAS_ONLY = {"Confederate Memorial Day"}   # other states keep a day of that name


def rename(cc, subdiv, en, local):
    """The names to print, or None for a line that does not belong on a calendar."""
    if cc == "SE":
        # the central bank's short days: its office hours, the days before the eves, and the day after Ascension Day
        if en.startswith("Day before ") or local.startswith("Dag före ") or local == "Klämdag":
            return None
        en, local = en.replace(" (from 2pm)", ""), local.replace(" (från kl. 14.00)", "")
        # the Friday; "Allhelgonaafton" is 31 October (sv.wikipedia.org/wiki/Alla_helgons_dag)
        return en, "Alla helgons afton" if local == "Allahelgonsafton" else local
    if en in TEXAS_ONLY and subdiv != "TX":
        return en, local
    base, tail = re.fullmatch(r"(.*?)( \(observed\))?", en).groups()
    base = NAMES.get(cc, {}).get(base, base)
    return base + (f" ({OBSERVED.get(cc, 'observed')})" if tail else ""), local


def nth(year, month, weekday, n):
    """The nth weekday (0 Monday) of a month; n = -1 is the last."""
    if n < 0:
        last = dt.date(year + month // 12, month % 12 + 1, 1) - dt.timedelta(days=1)
        return last - dt.timedelta(days=(last.weekday() - weekday) % 7)
    first = dt.date(year, month, 1)
    return first + dt.timedelta(days=(weekday - first.weekday()) % 7 + 7 * (n - 1))


def take(rows, test):
    """Removes the rows test(day, English name, letter) picks, and returns them."""
    out = [(key, value) for key, value in rows.items() if test(key[0], key[1], value[0])]
    for key, _ in out:
        del rows[key]
    return out


# Spain 2027, where the package guesses: the gazette's table of every region's days (BOE-A-2026-21254, 13 October 2026);
# for Ceuta also its local days, which hold for the whole city (BOCCE, 3 and 10 November 2026).
ASSUMPTION = ("Monday following Assumption Day", "Lunes siguiente a Asunción de la Virgen")
JOSEPH = ("Saint Joseph's Day", "San José")
SPAIN_2027 = {
    "MD": ("0503", {"0816": ASSUMPTION}),
    "PV": ("0319", {"1007": ("Anniversary of the first Basque Government", "Aniversario del primer Gobierno de Euskadi")}),
    "GA": ("", {"0319": JOSEPH}),
    "NC": ("", {"0319": JOSEPH}),
    "EX": ("", {"1011": ("Substitute for Assumption Day", "Sustitución de la Asunción de la Virgen")}),
    "VC": ("0624", {}),
    "CN": ("0531", {}),
    "CE": ("0309 0516 0614", {"0310": ("Eid al-Fitr", "Fiesta de Culminación del Ramadán-Eidul Fitr"),
                              "0517": ("Eid al-Adha", "Fiesta del Sacrificio-Eidul Adha")}),
    "ML": ("0309 0516", {"0310": ("Eid al-Fitr", "Fiesta del Eid Fitr"), "0517": ("Eid al-Adha", "Fiesta del Sacrificio-Aid Al Adha")}),
}


def spain(subdiv, rows):
    wrong, right = SPAIN_2027.get(subdiv, ("", {}))
    take(rows, lambda day, en, letter: day.year == 2027 and f"{day:%m%d}" in wrong.split() and letter == "p")
    for day, (en, local) in right.items():
        rows[(dt.date(2027, int(day[:2]), int(day[2:])), en, local)] = ("p", False)


def western_australia(subdiv, rows):
    """The Public and Bank Holiday Amendment Act 2026, in force from 2028 (see NAMES for the page): Labour Day on the
    second Monday of March (the third in a year with a state election), the King's Birthday on the second Monday of June,
    Western Australia Day on the second Monday of November, and two new days. The Show Day is proclaimed year by year, on
    the first Monday of the spring school holidays: given for 2028 and 2029 as the last Monday of September, unconfirmed."""
    if subdiv != "WA":
        return
    take(rows, lambda day, en, letter: day.year >= 2028 and en in ("Labour Day", "King's Birthday", "Western Australia Day"))
    for (day, en, _), _ in list(rows.items()):
        if en == "Good Friday" and day.year >= 2028:
            y = day.year
            rows[(day + dt.timedelta(days=1), "Easter Saturday", "")] = ("p", False)
            rows[(nth(y, 3, 0, 3 if y % 4 == 1 else 2), "Labour Day", "")] = ("p", False)
            rows[(nth(y, 6, 0, 2), "King's Birthday", "")] = ("p", False)
            rows[(nth(y, 11, 0, 2), "Western Australia Day", "")] = ("p", False)
            rows[(nth(y, 9, 0, -1), "Show Day", "")] = ("p", True)


def california(subdiv, rows):
    """Cesar Chavez Day is Farmworkers Day from 2026 (AB 2156), on 10 April from 2027 (SB 1394, chapter 708 of 2026)."""
    if subdiv != "CA":
        return
    for (day, _, local), value in take(rows, lambda day, en, letter: day.year >= 2026 and en.startswith("Cesar Chavez Day")):
        if day.month == 4:
            continue   # a Monday after a Sunday 31 March
        real = day if day.year == 2026 else dt.date(day.year, 4, 10)
        rows[(real, "Farmworkers Day", local)] = value
        if real.weekday() == 6:
            rows[(real + dt.timedelta(days=1), "Farmworkers Day (observed)", local)] = value


def hong_kong(rows):
    """The general holidays (gov.hk, the package's "optional") are the days off. Its "public" list, which generate.py marks
    w, names the same days another way; what it adds is a festival that falls on a Sunday."""
    off = {day for (day, _, _), (letter, _) in rows.items() if letter == "p"}
    take(rows, lambda day, en, letter: letter == "w" and (day.weekday() != 6 or day in off or "observed" in en))
    names = [("Lunar New Year's Day", "農曆年初一"), ("The second day of Lunar New Year", "農曆年初二"),
             ("The third day of Lunar New Year", "農曆年初三")]
    for day, en, _ in list(rows):   # the new year's Sunday is in neither list
        at = [n for n, _ in names].index(en) if en in [n for n, _ in names] else None
        for i, (name, local) in enumerate(names):
            sunday = day + dt.timedelta(days=i - at) if at is not None else None
            if sunday and sunday.weekday() == 6:
                rows.setdefault((sunday, name, local), ("w", False))


def india(rows):
    """2027: 14 January, not the 15th (Department of Personnel and Training, restricted holidays, annexure II)."""
    old, new = dt.date(2027, 1, 15), dt.date(2027, 1, 14)
    for (_, en, local), value in take(rows, lambda day, en, letter: day == old and letter == "o" and en in ("Makar Sankranti", "Magh Bihu")):
        rows[(new, en, local)] = value


def correct(cc, subdiv, rows):
    """Changes the rows of one country or region in place."""
    if cc == "ES":
        spain(subdiv, rows)
    elif cc == "AU":
        western_australia(subdiv, rows)
    elif cc == "US":
        california(subdiv, rows)
    elif cc == "HK":
        hong_kong(rows)
    elif cc == "IN":
        india(rows)
    elif cc == "NL":   # an official feestdag every year, a day off for most only every fifth (rijksoverheid.nl)
        for key, (letter, estimated) in rows.items():
            if key[1] == "Liberation Day" and letter == "o":
                rows[key] = ("w", estimated)
    elif cc == "DE" and subdiv == "BY":   # a public holiday in about 1,700 of Bavaria's 2,056 municipalities
        for key, (_, estimated) in rows.items():
            if key[1] == "Assumption Day":
                rows[key] = ("p", estimated)
