import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from app.rules import bearer, path_allowed, response_headers, upstream_headers

def test_all():
    assert path_allowed("rest/v1/projects")
    assert path_allowed("rest/v1/rpc/client_project_overview")
    for bad in ("auth/v1/token", "storage/v1/object/x", "rest/v1/../auth/v1/user", "/rest/v1/x", "rest/v1//x", "functions/v1/x", ""):
        assert not path_allowed(bad), bad
    assert bearer("Bearer abc") == "abc" and bearer("bearer  abc ") == "abc"
    assert bearer(None) is None and bearer("Basic abc") is None and bearer("Bearer ") is None
    h = upstream_headers({"Authorization": "Bearer x", "apikey": "browser", "Cookie": "s=1", "Prefer": "return=representation", "Content-Type": "application/json", "Host": "evil"}, "TOK", "SRV")
    assert h["authorization"] == "Bearer TOK" and h["apikey"] == "SRV"
    assert "cookie" not in h and "host" not in h and h["prefer"] == "return=representation"
    r = response_headers({"Content-Type": "application/json", "Set-Cookie": "a=b", "Content-Range": "0-1/2", "Server": "x"})
    assert set(r) == {"content-type", "content-range"}

if __name__ == "__main__":
    test_all(); print("rules ok")
