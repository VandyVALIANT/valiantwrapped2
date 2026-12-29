"""Where conference cities are, for the conference map.

Scopus gives only a city name for a conference ("Conference location"), so this table supplies the
country, continent and coordinates. A city that isn't here is left off the map, counted as
``unmapped`` and named in a build warning: add it below, checking which one it is when the name is
shared by several cities (the conference's website says).
"""

from __future__ import annotations

import re
from datetime import date

# Scopus city name (lower case) -> (city shown, state or country, continent, latitude, longitude)
PLACES: dict[str, tuple[str, str, str, float, float]] = {
    "barcelona": ("Barcelona", "Spain", "Europe", 41.39, 2.17),
    "bergen": ("Bergen", "Norway", "Europe", 60.39, 5.32),
    "burlingame": ("Burlingame", "California", "North America", 37.58, -122.35),
    "cairo": ("Cairo", "Egypt", "Africa", 30.04, 31.24),
    "chientan": ("Taipei", "Taiwan", "Asia", 25.08, 121.53),  # Chientan is a venue in Taipei (MIDL 2026)
    "cork": ("Cork", "Ireland", "Europe", 51.90, -8.47),
    "daegu": ("Daegu", "South Korea", "Asia", 35.87, 128.60),
    "daejeon": ("Daejeon", "South Korea", "Asia", 36.35, 127.38),
    "denver": ("Denver", "Colorado", "North America", 39.74, -104.99),
    "fort lauderdale": ("Fort Lauderdale", "Florida", "North America", 26.12, -80.14),
    "genoa": ("Genoa", "Italy", "Europe", 44.41, 8.93),
    "graz": ("Graz", "Austria", "Europe", 47.07, 15.44),
    "jeju island": ("Jeju Island", "South Korea", "Asia", 33.50, 126.53),
    "knoxville": ("Knoxville", "Tennessee", "North America", 35.96, -83.92),
    "leipzig": ("Leipzig", "Germany", "Europe", 51.34, 12.37),
    "lisbon": ("Lisbon", "Portugal", "Europe", 38.72, -9.14),
    "london": ("London", "United Kingdom", "Europe", 51.51, -0.13),
    "malmö": ("Malmö", "Sweden", "Europe", 55.60, 13.00),
    "minneapolis": ("Minneapolis", "Minnesota", "North America", 44.98, -93.27),
    "montreal": ("Montreal", "Canada", "North America", 45.50, -73.57),
    "munich": ("Munich", "Germany", "Europe", 48.14, 11.58),
    "orlando": ("Orlando", "Florida", "North America", 28.54, -81.38),
    "puebla": ("Puebla", "Mexico", "North America", 19.04, -98.20),
    "rabat": ("Rabat", "Morocco", "Africa", 34.02, -6.84),
    "rio de janeiro": ("Rio de Janeiro", "Brazil", "South America", -22.91, -43.17),
    "san diego": ("San Diego", "California", "North America", 32.72, -117.16),
    "seoul": ("Seoul", "South Korea", "Asia", 37.57, 126.98),
    "singapore": ("Singapore", "", "Asia", 1.35, 103.82),
    "thessaloniki": ("Thessaloniki", "Greece", "Europe", 40.64, 22.94),
    "toulouse": ("Toulouse", "France", "Europe", 43.60, 1.44),
    "tucson": ("Tucson", "Arizona", "North America", 32.22, -110.97),
    "vancouver": ("Vancouver", "Canada", "North America", 49.28, -123.12),
}

_MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september",
           "october", "november", "december"]
_START = re.compile(r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})")


def find_place(location: str) -> tuple[str, str, str, float, float] | None:
    """The table row for a Scopus location; "Vancouver, BC" falls back to "Vancouver"."""
    text = " ".join(location.split()).casefold()
    return PLACES.get(text) or PLACES.get(text.split(",")[0].strip())


def start_date(text: str) -> date | None:
    """First day in Scopus's "15 February 2026 through 19 February 2026"; None if it can't be read."""
    m = _START.search(text)
    if not m or m[2].lower() not in _MONTHS:
        return None
    try:
        return date(int(m[3]), _MONTHS.index(m[2].lower()) + 1, int(m[1]))
    except ValueError:
        return None
