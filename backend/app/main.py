"""QUADE Connect API.

The browser sends its database requests here. The API checks that a signed-in user's token is present,
then forwards the request to Supabase (PostgREST) *with that user's JWT*, so Row Level Security
policies and RPC permissions are enforced exactly as before. Configuration comes from backend/.env.
"""
import httpx
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from . import config
from .daily_quotes import get_quote_pool, quote_candidates
from .rules import ALLOWED_METHODS, bearer, path_allowed, response_headers, upstream_headers

app = FastAPI(title="QUADE Connect API", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Range", "Content-Profile", "Preference-Applied"],
)

_client: httpx.AsyncClient | None = None


@app.on_event("startup")
async def _startup() -> None:
    global _client
    _client = httpx.AsyncClient(timeout=config.REQUEST_TIMEOUT)
    if config.missing():
        print(f"WARNING: backend/.env is missing {', '.join(config.missing())}. Database requests will return 503.")


@app.on_event("shutdown")
async def _shutdown() -> None:
    if _client:
        await _client.aclose()


@app.get("/api/health")
async def health():
    miss = config.missing()
    return JSONResponse({"ok": not miss, "missing_env": miss}, status_code=200 if not miss else 503)


def _quote_date() -> date:
    try:
        return datetime.now(ZoneInfo(config.QUOTE_TIMEZONE)).date()
    except ZoneInfoNotFoundError:
        return date.today()


def _daily_headers(token: str) -> dict[str, str]:
    return {
        "apikey": config.SUPABASE_KEY,
        "authorization": f"Bearer {token}",
        "accept": "application/json",
        "content-type": "application/json",
    }


async def _daily_user_id(token: str) -> str:
    if config.missing():
        raise HTTPException(status_code=503, detail="The API is not configured for daily quotes.")
    assert _client is not None
    try:
        response = await _client.get(
            f"{config.SUPABASE_URL}/auth/v1/user",
            headers={"apikey": config.SUPABASE_KEY, "authorization": f"Bearer {token}"},
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not verify your session.") from exc
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="Sign in again to view your daily quote.")
    user_id = response.json().get("id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Sign in again to view your daily quote.")
    try:
        active_user = await _client.get(
            f"{config.SUPABASE_URL}/rest/v1/rpc/daily_quotes_is_active_user",
            headers=_daily_headers(token),
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not verify account access.") from exc
    if active_user.status_code >= 400:
        raise HTTPException(status_code=503, detail="Daily quotes are not configured yet. Apply the daily quotes database migration.")
    if active_user.json() is not True:
        raise HTTPException(status_code=403, detail="Daily quotes are available to active signed-in accounts.")
    return str(user_id)


async def _daily_db_request(method: str, path: str, token: str, **kwargs) -> httpx.Response:
    allow_quote_conflict = kwargs.pop("allow_quote_conflict", False)
    assert _client is not None
    try:
        response = await _client.request(
            method,
            f"{config.SUPABASE_URL}/rest/v1/{path}",
            headers=_daily_headers(token),
            **kwargs,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Daily quote storage is unavailable.") from exc
    if response.status_code >= 400:
        if allow_quote_conflict and response.status_code == 400:
            try:
                error = response.json()
                if error.get("code") == "P0001" and error.get("message") == "QUOTE_ALREADY_USED":
                    return response
            except (ValueError, AttributeError):
                pass
        raise HTTPException(status_code=503, detail="Could not save or load your daily quote. Check the database migration and try again.")
    return response


async def _quote_for_day(user_id: str, quote_date: date, token: str) -> dict:
    response = await _daily_db_request(
        "GET",
        "daily_employee_quotes",
        token,
        params={
            "select": "id,user_id,quote_date,quote_id,quote_text,author,source,liked,dismissed_at,created_at",
            "user_id": f"eq.{user_id}",
            "quote_date": f"eq.{quote_date.isoformat()}",
            "limit": "1",
        },
    )
    rows = response.json()
    return rows[0] if rows else {}


@app.get("/api/daily-quote")
async def daily_quote(request: Request):
    token = bearer(request.headers.get("authorization"))
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required.")
    user_id = await _daily_user_id(token)
    today = _quote_date()
    assigned = await _quote_for_day(user_id, today, token)
    if not assigned:
        recent_response = await _daily_db_request(
            "GET",
            "daily_employee_quotes",
            token,
            params={
                "select": "quote_id",
                "user_id": f"eq.{user_id}",
                "and": f"(quote_date.gte.{(today - timedelta(days=30)).isoformat()},quote_date.lt.{today.isoformat()})",
                "order": "quote_date.desc",
                "limit": "30",
            },
        )
        recent_ids = {str(row["quote_id"]) for row in recent_response.json() if row.get("quote_id") is not None}
        assert _client is not None
        pool, source = await get_quote_pool(_client)
        for selected in quote_candidates(pool, recent_ids):
            result = await _daily_db_request(
                "POST",
                "rpc/daily_quote_assign",
                token,
                allow_quote_conflict=True,
                json={
                    "p_quote_id": selected["quote_id"],
                    "p_quote_text": selected["quote_text"],
                    "p_author": selected["author"],
                    "p_source": source,
                    "p_quote_date": today.isoformat(),
                },
            )
            if result.status_code < 400:
                break
        # The RPC is idempotent; read its canonical row in case another login
        # assigned today's quote at the same time.
        assigned = await _quote_for_day(user_id, today, token)
    if not assigned:
        raise HTTPException(status_code=503, detail="No unused daily quote is available right now. Please try again later.")
    return JSONResponse(assigned, headers={"Cache-Control": "private, no-store"})


class LikeDailyQuote(BaseModel):
    quote_date: date
    liked: bool


@app.patch("/api/daily-quote/like")
async def like_daily_quote(body: LikeDailyQuote, request: Request):
    token = bearer(request.headers.get("authorization"))
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required.")
    user_id = await _daily_user_id(token)
    if body.quote_date != _quote_date():
        raise HTTPException(status_code=409, detail="Only today's assigned quote can be liked.")
    await _daily_db_request(
        "POST",
        "rpc/daily_quote_set_liked",
        token,
        json={"p_quote_date": body.quote_date.isoformat(), "p_liked": body.liked},
    )
    assigned = await _quote_for_day(user_id, body.quote_date, token)
    if not assigned:
        raise HTTPException(status_code=404, detail="Today's quote was not found.")
    return JSONResponse(assigned, headers={"Cache-Control": "private, no-store"})


class DismissDailyQuote(BaseModel):
    quote_date: date
    dismissed: bool = True


@app.patch("/api/daily-quote/dismiss")
async def dismiss_daily_quote(body: DismissDailyQuote, request: Request):
    token = bearer(request.headers.get("authorization"))
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required.")
    user_id = await _daily_user_id(token)
    if body.quote_date != _quote_date():
        raise HTTPException(status_code=409, detail="Only today's quote can be dismissed.")
    await _daily_db_request(
        "POST",
        "rpc/daily_quote_set_dismissed",
        token,
        json={"p_quote_date": body.quote_date.isoformat(), "p_dismissed": body.dismissed},
    )
    assigned = await _quote_for_day(user_id, body.quote_date, token)
    if not assigned:
        raise HTTPException(status_code=404, detail="Today's quote was not found.")
    return JSONResponse(assigned, headers={"Cache-Control": "private, no-store"})


@app.api_route("/api/{path:path}", methods=sorted(ALLOWED_METHODS))
async def proxy(path: str, request: Request):
    if config.missing():
        return JSONResponse({"message": "API is not configured: backend/.env is missing " + ", ".join(config.missing()) + "."}, status_code=503)
    if not path_allowed(path):
        return JSONResponse({"message": "Not found"}, status_code=404)

    token = bearer(request.headers.get("authorization"))
    if not token:
        return JSONResponse({"message": "Sign in required"}, status_code=401)

    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > config.MAX_BODY_BYTES:
        return JSONResponse({"message": "Request too large"}, status_code=413)
    body = await request.body()
    if len(body) > config.MAX_BODY_BYTES:
        return JSONResponse({"message": "Request too large"}, status_code=413)

    assert _client is not None
    try:
        up = await _client.request(
            request.method,
            f"{config.SUPABASE_URL}/{path}",
            params=list(request.query_params.multi_items()),
            content=body or None,
            headers=upstream_headers(dict(request.headers), token, config.SUPABASE_KEY),
        )
    except httpx.TimeoutException:
        return JSONResponse({"message": "Database timed out"}, status_code=504)
    except httpx.HTTPError:
        return JSONResponse({"message": "Database unreachable"}, status_code=502)

    return Response(content=up.content, status_code=up.status_code, headers=response_headers(dict(up.headers)))
