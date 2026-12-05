"""Create a fresh demo organization inside the isolated local staging container."""
import json
import os
from datetime import datetime, timedelta
from secrets import token_hex, token_urlsafe
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from server import connect, hasher

origin = "https://localhost:8443"
if os.environ.get("PORTAL_DOMAIN") != "localhost:8443":
    raise SystemExit("Use the local staging stack")

suffix = token_hex(4)
name = "AnyDoor Flow Demo " + suffix
accounts = {}
with connect() as db:
    org = db.execute("INSERT INTO organizations(name) VALUES(%s) RETURNING id", (name,)).fetchone()["id"]
    for role in ("super_admin", "manager", "operator"):
        email = f"{role.replace('_', '-')}+{suffix}@example.invalid"
        password = token_urlsafe(18)
        row = db.execute(
            "INSERT INTO members(org,email,password,role) VALUES(%s,%s,%s,%s) RETURNING id",
            (org, email, hasher.hash(password), role),
        ).fetchone()
        accounts[role] = {"email": email, "password": password, "id": row["id"]}


def request(path, payload=None, cookie=""):
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"Origin": origin, "Content-Type": "application/json", "Cookie": cookie}
    with urlopen(Request("http://127.0.0.1:8000/api/" + path, data, headers), timeout=10) as response:
        return json.load(response), response.headers.get("Set-Cookie", "").split(";")[0]


cookies = {}
for role, account in accounts.items():
    _, cookie = request("login", {"email": account["email"], "password": account["password"]})
    board, _ = request("board", cookie=cookie)
    assert board["role"] == role
    cookies[role] = cookie

expires = (datetime.now(ZoneInfo("Asia/Qatar")).date() + timedelta(days=30)).isoformat()
request("plan", {"seats": 2, "devices_per_member": 1, "expires": expires}, cookies["super_admin"])
manager = cookies["manager"]
operator_id = accounts["operator"]["id"]
request("licenses", {"name": "Demo operator license", "member": operator_id, "expires": expires, "seats": 1}, manager)
route = "Doha Demo Route"
request("presets", {"name": route, "points": [[25.28, 51.53], [25.29, 51.53]]}, manager)
board, _ = request("board", cookie=manager)
assert board["paid_plan"]["seats"] == 2
assert any(item["member"] == operator_id for item in board["licenses"])
route_id = next(p["id"] for p in board["presets"] if p["name"] == route)
shift = "Daily Doha Demo"
request("shifts", {"name": shift, "member": operator_id, "preset": route_id,
                   "days": list(range(1, 8)), "starts": "00:00", "ends": "23:59"}, manager)
board, _ = request("board", cookie=cookies["operator"])
assert board["expires_at"]
assert any(s["name"] == shift and s["preset"] == route_id for s in board["shifts"])
assert any(p["id"] == route_id and p["name"] == route for p in board["routes"])
for cookie in cookies.values():
    request("logout", {}, cookie)
print(json.dumps({"organization": name, "accounts": accounts, "expires": expires,
                  "shift": shift, "route": route}))
