"""Cached DummyJSON quote pool and trusted fallback content for daily assignments."""
import asyncio
import random
import re
import time
from typing import Any

import httpx

QUOTE_CACHE_SECONDS = 6 * 60 * 60

# Authored for the application so fallback attribution stays accurate when the
# external quote service is unavailable.
FALLBACK_QUOTES = [
    ("fallback-01", "Keep going. You are making progress.", "QUADE Connect"),
    ("fallback-02", "You can do more than you think.", "QUADE Connect"),
    ("fallback-03", "Small steps lead to big results.", "QUADE Connect"),
    ("fallback-04", "Start today. Learn as you go.", "QUADE Connect"),
    ("fallback-05", "Good work starts with a clear plan.", "QUADE Connect"),
    ("fallback-06", "Mistakes help us learn and grow.", "QUADE Connect"),
    ("fallback-07", "A strong team can do more together.", "QUADE Connect"),
    ("fallback-08", "Be kind, work hard, and keep learning.", "QUADE Connect"),
    ("fallback-09", "Your effort matters. Keep trying.", "QUADE Connect"),
    ("fallback-10", "Every day is a chance to improve.", "QUADE Connect"),
    ("fallback-11", "Listen well. Share ideas. Help your team.", "QUADE Connect"),
    ("fallback-12", "One good idea can make a difference.", "QUADE Connect"),
    ("fallback-13", "Focus on the next step.", "QUADE Connect"),
    ("fallback-14", "Do your best, one task at a time.", "QUADE Connect"),
    ("fallback-15", "Your hard work will help you grow.", "QUADE Connect"),
    ("fallback-16", "Ask questions. Stay curious. Keep growing.", "QUADE Connect"),
    ("fallback-17", "Together, we can solve hard problems.", "QUADE Connect"),
    ("fallback-18", "Bring a positive attitude to today.", "QUADE Connect"),
]

MAX_SIMPLE_QUOTE_WORDS = 16
COMPLEX_WORDS = {
    "achievement", "achieve", "ambition", "circumstance", "consistency", "determination",
    "excellence", "extraordinary", "imagination", "innovation", "inspiration", "opportunity",
    "perseverance", "possibility", "responsibility", "significance", "transformation",
}


def is_simple_quote(text: str) -> bool:
    """Keep quotes short and avoid obviously long or difficult words."""
    words = re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", text)
    if not words or len(words) > MAX_SIMPLE_QUOTE_WORDS:
        return False
    return not any(word.lower() in COMPLEX_WORDS or len(word) > 12 for word in words)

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
                and is_simple_quote(row["quote"].strip())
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
