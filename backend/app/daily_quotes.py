"""Cached DummyJSON quote pool and trusted fallback content for daily assignments."""
import asyncio
import random
import time
from typing import Any

import httpx

QUOTE_CACHE_SECONDS = 6 * 60 * 60

# Authored for the application so fallback attribution stays accurate when the
# external quote service is unavailable.
FALLBACK_QUOTES = [
    ("fallback-01", "Small, steady steps create meaningful progress.", "QUADE Connect"),
    ("fallback-02", "Every finished task began with a decision to start.", "QUADE Connect"),
    ("fallback-03", "Good work grows through care, patience, and practice.", "QUADE Connect"),
    ("fallback-04", "A clear next step can turn a difficult day around.", "QUADE Connect"),
    ("fallback-05", "Progress is built one thoughtful action at a time.", "QUADE Connect"),
    ("fallback-06", "Consistency makes room for excellent work.", "QUADE Connect"),
    ("fallback-07", "Bring curiosity to the challenge in front of you.", "QUADE Connect"),
    ("fallback-08", "Your effort today is part of what you build tomorrow.", "QUADE Connect"),
    ("fallback-09", "Good teams make hard things easier to do well.", "QUADE Connect"),
    ("fallback-10", "Focus on what you can improve, then take the next step.", "QUADE Connect"),
    ("fallback-11", "Thoughtful work leaves things better than it found them.", "QUADE Connect"),
    ("fallback-12", "A little progress is still progress worth keeping.", "QUADE Connect"),
    ("fallback-13", "Make today useful, and let tomorrow build on it.", "QUADE Connect"),
    ("fallback-14", "Ask a good question, learn what you can, and keep moving.", "QUADE Connect"),
    ("fallback-15", "The quality of your work reflects the care you give it.", "QUADE Connect"),
    ("fallback-16", "Challenges are easier when you meet them one step at a time.", "QUADE Connect"),
    ("fallback-17", "Reliable progress is a powerful kind of achievement.", "QUADE Connect"),
    ("fallback-18", "Give your attention to the work that matters most.", "QUADE Connect"),
]

_quote_cache: list[dict[str, Any]] = []
_quote_cache_expires = 0.0
_quote_cache_lock = asyncio.Lock()


async def get_quote_pool(client: httpx.AsyncClient) -> tuple[list[dict[str, Any]], str]:
    """Return cached external quotes, stale cached quotes, or authored fallback quotes."""
    global _quote_cache, _quote_cache_expires
    if _quote_cache and time.monotonic() < _quote_cache_expires:
        return _quote_cache, "DummyJSON Quotes API"

    async with _quote_cache_lock:
        if _quote_cache and time.monotonic() < _quote_cache_expires:
            return _quote_cache, "DummyJSON Quotes API"
        try:
            response = await client.get("https://dummyjson.com/quotes", params={"limit": 0}, timeout=5.0)
            response.raise_for_status()
            payload = response.json()
            rows = payload.get("quotes", [])
            quotes = [
                {"quote_id": str(row["id"]), "quote_text": row["quote"].strip(), "author": row["author"].strip()}
                for row in rows
                if isinstance(row, dict)
                and isinstance(row.get("id"), (int, str))
                and isinstance(row.get("quote"), str) and row["quote"].strip()
                and isinstance(row.get("author"), str) and row["author"].strip()
            ]
            if not quotes:
                raise ValueError("The quote API returned no usable quotes.")
            _quote_cache = quotes
            _quote_cache_expires = time.monotonic() + QUOTE_CACHE_SECONDS
            return _quote_cache, "DummyJSON Quotes API"
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            if _quote_cache:
                return _quote_cache, "DummyJSON Quotes API (cached)"
            return [
                {"quote_id": quote_id, "quote_text": quote_text, "author": author}
                for quote_id, quote_text, author in FALLBACK_QUOTES
            ], "QUADE Connect fallback"


def choose_quote(pool: list[dict[str, Any]], recent_ids: set[str]) -> dict[str, Any]:
    fresh = [quote for quote in pool if quote["quote_id"] not in recent_ids]
    return random.choice(fresh or pool)


def quote_candidates(pool: list[dict[str, Any]], recent_ids: set[str]) -> list[dict[str, Any]]:
    """Randomize the order while preferring quotes this employee has not seen recently."""
    fresh = [quote for quote in pool if quote["quote_id"] not in recent_ids]
    candidates = fresh or list(pool)
    random.shuffle(candidates)
    return candidates
