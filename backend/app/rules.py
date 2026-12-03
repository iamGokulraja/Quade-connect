"""Pure helpers (no framework imports) so they can be unit-tested anywhere."""

# Only the database API (tables + RPC) is proxied. Auth, Storage and Realtime stay direct to Supabase.
ALLOWED_PREFIXES = ("rest/v1/",)
ALLOWED_METHODS = {"GET", "HEAD", "POST", "PATCH", "PUT", "DELETE"}

# Request headers that are safe to forward to PostgREST.
FORWARD_REQUEST = {
    "accept", "accept-profile", "content-profile", "content-type", "prefer", "range", "range-unit", "x-client-info",
}
# Response headers returned to the browser.
FORWARD_RESPONSE = {"content-type", "content-range", "content-profile", "preference-applied", "etag", "location"}


def path_allowed(path: str) -> bool:
    if ".." in path or "\\" in path or "//" in path or path.startswith("/"):
        return False
    return path.startswith(ALLOWED_PREFIXES)


def bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return None
    return parts[1].strip()


def upstream_headers(incoming: dict[str, str], token: str, api_key: str) -> dict[str, str]:
    out = {k: v for k, v in ((k.lower(), v) for k, v in incoming.items()) if k in FORWARD_REQUEST}
    out["apikey"] = api_key          # server-held key; whatever the browser sent is ignored
    out["authorization"] = f"Bearer {token}"  # the user's own JWT -> RLS applies
    return out


def response_headers(upstream: dict[str, str]) -> dict[str, str]:
    return {k: v for k, v in ((k.lower(), v) for k, v in upstream.items()) if k in FORWARD_RESPONSE}
