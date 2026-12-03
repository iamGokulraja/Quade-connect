"""QUADE Connect API.

The browser sends its database requests here. The API checks that a signed-in user's token is present,
then forwards the request to Supabase (PostgREST) *with that user's JWT*, so Row Level Security
policies and RPC permissions are enforced exactly as before. Configuration comes from backend/.env.
"""
import httpx
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config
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
