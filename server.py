from contextlib import asynccontextmanager
from datetime import datetime, time, timedelta, timezone
from getpass import getpass
from hashlib import sha256
import os
import secrets
import sys

import psycopg
from psycopg.rows import dict_row
from redis import Redis
from redis.backoff import NoBackoff
from redis.retry import Retry
from redis.exceptions import ConnectionError as CacheUnavailable, TimeoutError as CacheTimeout
from fastapi.responses import JSONResponse
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles
from pydantic import AwareDatetime, BaseModel, Field

cache = Redis(host="cache", decode_responses=True, socket_timeout=3, socket_connect_timeout=2, health_check_interval=30, retry=Retry(NoBackoff(), 0))
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_urlsafe(32))


def connect():
    return psycopg.connect(row_factory=dict_row, connect_timeout=3, options="-c statement_timeout=10000 -c lock_timeout=5000")


@asynccontextmanager
async def lifespan(app):
    with connect() as db:
        db.execute("SELECT pg_advisory_xact_lock(511844301)")
        db.execute(open("schema.sql", encoding="utf-8").read())
        db.execute(open("fleet.sql", encoding="utf-8").read())
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.exception_handler(RequestValidationError)
async def invalid_request(req: Request, exc: RequestValidationError):
    return JSONResponse({"detail": "Please check your entries and try again."}, status_code=422)


@app.exception_handler(CacheTimeout)
@app.exception_handler(CacheUnavailable)
@app.exception_handler(psycopg.OperationalError)
async def dependency_unavailable(req: Request, exc: Exception):
    return JSONResponse({"detail":"Service temporarily unavailable. Please retry."},status_code=503,headers={"Retry-After":"3"})


@app.middleware("http")
async def origin_guard(req: Request, call_next):
    if req.method not in ("GET", "HEAD") and req.url.path not in ("/api/device/heartbeat","/api/v1/client/heartbeat") and req.headers.get("origin") != "https://" + os.environ["PORTAL_DOMAIN"]:
        response = JSONResponse({"detail": "Request origin is not allowed."}, status_code=403)
    else:
        response = await call_next(req)
    if req.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


class Login(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=256)


class Shift(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    days: list[int] = Field(min_length=1, max_length=7)
    starts: time
    ends: time
    member: int | None = None
    locked: bool = False
    preset: int | None = None


def session(req: Request):
    return "session:" + sha256(req.cookies.get("portal", "").encode()).hexdigest()


def signed_in(req: Request):
    uid = cache.get(session(req))
    if uid:
        with connect() as db:
            row = db.execute("""SELECT m.id,m.org,m.email,m.role FROM members m JOIN organizations o ON o.id=m.org
                WHERE m.id=%s AND m.is_active AND o.status='ACTIVE'""", (uid,)).fetchone()
            if row:
                scope = req.headers.get("x-organization")
                if scope and row["role"] == "super_admin":
                    if not scope.isdecimal() or len(scope)>18 or not db.execute("SELECT id FROM organizations WHERE id=%s",(int(scope),)).fetchone():
                        raise HTTPException(422,"Unknown organization")
                    row["org"] = int(scope)
                return row
    raise HTTPException(401, "Sign in to continue")


def manager(user=Depends(signed_in)):
    if user["role"] == "operator":
        raise HTTPException(403,"Manager access required")
    return user


@app.post("/api/shifts/{shift_id}/pause")
@app.post("/api/shifts/{shift_id}/resume")
def change_shift_pause(shift_id:int,req:Request,user=Depends(signed_in)):
    action=req.url.path.rsplit("/",1)[-1]
    if user["role"] != "operator":
        raise HTTPException(403,"Operator access required")
    with connect() as db:
        assignment = db.execute("SELECT locked FROM shifts WHERE id=%s AND org=%s AND (member IS NULL OR member=%s) FOR UPDATE",(shift_id,user["org"],user["id"])).fetchone()
        if not assignment:
            raise HTTPException(404,"Shift not found")
        if assignment["locked"]:
            raise HTTPException(403,"Manager locked this assignment")
        if action=="pause":
            db.execute("""INSERT INTO shift_pauses(shift,member,until_time)
                VALUES(%s,%s,now()+interval '30 minutes')
                ON CONFLICT(shift,member) DO UPDATE SET until_time=excluded.until_time""",
                (shift_id,user["id"]))
            event="Paused own assignment for 30 minutes"
        else:
            # Leave the shortened pause as the shared route playback epoch.
            resumed=db.execute("""UPDATE shift_pauses SET until_time=now()
                WHERE shift=%s AND member=%s AND until_time>now() RETURNING shift""",
                (shift_id,user["id"])).fetchone()
            if not resumed:
                return {"ok":True}
            event="Resumed own assignment"
        db.execute("INSERT INTO audit(org,actor,action,shift) VALUES(%s,%s,%s,%s)",
                   (user["org"],user["id"],event,shift_id))
    return {"ok":True}


@app.post("/api/login")
def login(data: Login, res: Response):
    email = data.email.strip().lower()
    key = "attempt:" + sha256(email.encode()).hexdigest()
    attempts = cache.eval("local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],300) end; return n", 1, key)
    if attempts > 8:
        raise HTTPException(429, "Try again in five minutes")
    with connect() as db:
        row = db.execute("""SELECT m.* FROM members m JOIN organizations o ON o.id=m.org
            WHERE m.email=%s AND m.is_active AND o.status='ACTIVE'""", (email,)).fetchone()
    try:
        hasher.verify(row["password"] if row else dummy, data.password)
    except VerifyMismatchError:
        raise HTTPException(401, "Invalid credentials")
    if not row:
        raise HTTPException(401, "Invalid credentials")
    with connect() as db:
        db.execute("UPDATE members SET last_login_at=now() WHERE id=%s",(row["id"],))
    token = secrets.token_urlsafe(32)
    cache.setex("session:" + sha256(token.encode()).hexdigest(), 28800, row["id"])
    res.set_cookie("portal", token, max_age=28800, httponly=True, secure=True, samesite="strict")
    return {"ok": True}


@app.post("/api/logout")
def logout(req: Request, res: Response):
    cache.delete(session(req))
    res.delete_cookie("portal", secure=True, httponly=True, samesite="strict")
    return {"ok": True}


@app.get("/api/health")
def health():
    with connect() as db:
        db.execute("SELECT 1")
    cache.ping()
    return {"status":"ready","build":os.getenv("APP_BUILD","Unlabelled")}


class GpsCheckIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float = Field(ge=0, le=100000)
    captured_at: AwareDatetime


@app.post("/api/check-ins", status_code=201)
def check_in(data: GpsCheckIn, user=Depends(signed_in)):
    if user["role"] != "operator":
        raise HTTPException(403, "Operator access required")
    age = datetime.now(timezone.utc) - data.captured_at
    if not timedelta(seconds=-60) <= age <= timedelta(minutes=5):
        raise HTTPException(422, "Take a new location reading and try again")
    with connect() as db:
        row = db.execute("""INSERT INTO gps_checkins(org,member,latitude,longitude,accuracy_m,captured_at)
            VALUES(%s,%s,%s,%s,%s,%s)
            ON CONFLICT(org,member) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,
                accuracy_m=excluded.accuracy_m,captured_at=excluded.captured_at,received_at=now()
            WHERE gps_checkins.captured_at < excluded.captured_at RETURNING received_at""",
            (user["org"],user["id"],data.latitude,data.longitude,data.accuracy_m,data.captured_at)).fetchone()
        if not row:
            raise HTTPException(409, "A newer check-in already exists")
    return row


class CheckInWithdrawal(BaseModel):
    received_at: AwareDatetime


@app.post("/api/check-ins/withdraw")
def withdraw_check_in(data: CheckInWithdrawal, user=Depends(signed_in)):
    if user["role"] != "operator":
        raise HTTPException(403, "Operator access required")
    with connect() as db:
        row = db.execute("""DELETE FROM gps_checkins
            WHERE org=%s AND member=%s AND received_at=%s RETURNING member""",
            (user["org"], user["id"], data.received_at)).fetchone()
        if not row:
            raise HTTPException(409, "The check-in changed. Refresh before withdrawing it.")
    return {"ok": True}


class MapPin(BaseModel):
    latitude: float = Field(ge=24.45, le=26.20)
    longitude: float = Field(ge=50.70, le=51.65)


@app.post("/api/map-pins")
def share_map_pin(data: MapPin, user=Depends(signed_in)):
    if user["role"] != "operator":
        raise HTTPException(403, "Operator access required")
    if not boundary.covers(Point(data.longitude, data.latitude)):
        raise HTTPException(422, "Choose a point inside Qatar")
    with connect() as db:
        return db.execute("""INSERT INTO shared_map_pins(org,member,latitude,longitude)
            VALUES(%s,%s,%s,%s) ON CONFLICT(org,member) DO UPDATE SET
            latitude=excluded.latitude,longitude=excluded.longitude,shared_at=now()
            RETURNING latitude,longitude,shared_at""",
            (user["org"], user["id"], data.latitude, data.longitude)).fetchone()


@app.get("/api/board")
def board(user=Depends(signed_in)):
    with connect() as db:
        profile = {"email": user["email"], "organization_name": db.execute(
            "SELECT name FROM organizations WHERE id=%s", (user["org"],)
        ).fetchone()["name"]}
        if user["role"] == "operator":
            scope = (user["id"],user["org"],user["id"])
            shifts = db.execute("""SELECT s.id,s.name,s.locked,s.days,s.starts,s.ends,s.member,s.preset,
                    CASE WHEN NOT s.locked THEN p.until_time END AS resume_at,
                    CASE WHEN NOT s.locked AND p.until_time>now() THEN p.until_time END AS paused_until
                FROM shifts s LEFT JOIN shift_pauses p ON p.shift=s.id AND p.member=%s
                WHERE s.org=%s AND (s.member IS NULL OR s.member=%s)
                ORDER BY s.member NULLS LAST,s.id""",scope).fetchall()
            entitlement = db.execute("""SELECT now() AS server_now,
                    (SELECT (least(max(l.expires),p.expires)+1)::timestamp AT TIME ZONE 'Asia/Qatar'
                     FROM licenses l JOIN paid_plans p ON p.org=l.org
                     WHERE l.org=%s AND l.member=%s AND NOT l.revoked
                     GROUP BY p.expires) AS expires_at""",(user["org"],user["id"])).fetchone()
            routes = []
            if entitlement["expires_at"] and entitlement["expires_at"] > entitlement["server_now"]:
                routes = db.execute("""SELECT r.id,r.name,r.points FROM presets r WHERE r.org=%s
                    AND EXISTS(SELECT 1 FROM shifts s WHERE s.org=r.org AND s.preset=r.id
                    AND (s.member=%s OR s.member IS NULL))""",(user["org"],user["id"])).fetchall()
            last_checkin = db.execute("""SELECT latitude,longitude,accuracy_m,captured_at,received_at
                FROM gps_checkins WHERE org=%s AND member=%s""",(user["org"],user["id"])).fetchone()
            pin = db.execute("SELECT latitude,longitude,shared_at FROM shared_map_pins WHERE org=%s AND member=%s", (user["org"],user["id"])).fetchone()
            return {"role":"operator","shared_pin":pin,"shifts":shifts,"routes":routes,"last_checkin":last_checkin,**entitlement,**profile}
        def rows(sql):
            return db.execute(sql, (user["org"],)).fetchall()
        return {**profile, "catalogue": db.execute("SELECT * FROM subscription_plans ORDER BY code").fetchall(), "paid_plan": db.execute("SELECT seats,devices_per_member,expires,catalogue_code,price_qar FROM paid_plans WHERE org=%s",(user["org"],)).fetchone(), "role": user["role"], "organization": user["org"], "organizations": db.execute("SELECT id,name FROM organizations ORDER BY name").fetchall() if user["role"]=="super_admin" else [], "members": rows("SELECT id,email FROM members WHERE org=%s ORDER BY email"),
                "map_pins": rows("SELECT p.member,m.email,p.latitude,p.longitude,p.shared_at FROM shared_map_pins p JOIN members m ON m.org=p.org AND m.id=p.member WHERE p.org=%s ORDER BY p.shared_at DESC"),
                "presets": rows("SELECT id,name,points FROM presets WHERE org=%s ORDER BY name"),
                "licenses": rows("SELECT * FROM licenses WHERE org=%s ORDER BY id DESC"),
                "devices": rows("SELECT d.id,d.name,d.seen,d.revoked,l.name AS license FROM devices d JOIN licenses l ON l.id=d.license WHERE l.org=%s ORDER BY d.id"),
                "shifts": rows("SELECT * FROM shifts WHERE org=%s ORDER BY starts,id"),
                "check_ins": rows("""SELECT c.member,m.email,c.latitude,c.longitude,c.accuracy_m,c.captured_at,c.received_at
                    FROM gps_checkins c JOIN members m ON m.org=c.org AND m.id=c.member
                    WHERE c.org=%s ORDER BY c.received_at DESC"""),
                "audit": rows("SELECT a.action,a.shift,a.happened,m.email FROM audit a JOIN members m ON m.id=a.actor WHERE a.org=%s ORDER BY a.id DESC LIMIT 50")}


@app.get("/api/v1/client/schedules")
def client_schedules(user=Depends(signed_in)):
    if user["role"] != "operator":
        raise HTTPException(403, "Operator access required")
    data = board(user)
    return {key:data[key] for key in ("server_now","expires_at","shifts","routes")}


@app.post("/api/v1/admin/schedules/assign", status_code=201)
@app.post("/api/shifts/{shift_id}/update")
@app.post("/api/shifts", status_code=201)
def create_shift(s: Shift, user=Depends(manager), shift_id: int | None = None):
    with connect() as db:
        return save_shift(db,s,user,shift_id)


def authorize_personal_shift(db,user,shift_id):
    if user["role"] != "operator" or not db.execute("""SELECT l.id FROM licenses l
        JOIN paid_plans p ON p.org=l.org WHERE l.org=%s AND l.member=%s AND NOT l.revoked
        AND l.allow_self_schedule AND least(l.expires,p.expires)>=(now() AT TIME ZONE 'Asia/Qatar')::date
        FOR SHARE OF l,p""",(user["org"],user["id"])).fetchone():
        raise HTTPException(403,"Personal schedule permission required")
    if shift_id is not None and not db.execute("""SELECT id FROM shifts
        WHERE id=%s AND org=%s AND member=%s AND created_by=%s AND NOT locked FOR UPDATE""",
        (shift_id,user["org"],user["id"],user["id"])).fetchone():
        raise HTTPException(404,"Editable personal schedule not found")


@app.post("/api/v1/client/schedules",status_code=201)
@app.put("/api/v1/client/schedules/{shift_id}")
def personal_schedule(s:Shift,user=Depends(signed_in),shift_id:int|None=None):
    if s.member not in (None,user["id"]) or s.locked:
        raise HTTPException(403,"Only personal unlocked schedules can be saved")
    with connect() as db:
        authorize_personal_shift(db,user,shift_id)
        return save_shift(db,s.model_copy(update={"member":user["id"]}),user,shift_id)


@app.delete("/api/v1/client/schedules/{shift_id}")
def delete_personal_schedule(shift_id:int,user=Depends(signed_in)):
    with connect() as db:
        authorize_personal_shift(db,user,shift_id)
        db.execute("DELETE FROM shifts WHERE id=%s",(shift_id,))
        db.execute("INSERT INTO audit(org,actor,shift,action) VALUES(%s,%s,%s,'Deleted personal shift')",
                   (user["org"],user["id"],shift_id))
    return {"ok":True}


class ShiftChanges(BaseModel):
    model_config = {"extra":"forbid"}
    name: str | None = None
    days: list[int] | None = None
    starts: time | None = None
    ends: time | None = None
    preset: int | None = None


@app.patch("/api/v1/client/schedules/{shift_id}")
def edit_personal_schedule(shift_id:int, changes:ShiftChanges, user=Depends(signed_in)):
    with connect() as db:
        authorize_personal_shift(db,user,shift_id)
        current=db.execute("SELECT name,days,starts,ends,preset,member,locked FROM shifts WHERE id=%s",
                           (shift_id,)).fetchone()
        try:
            shift=Shift.model_validate({**current,**changes.model_dump(exclude_unset=True)})
        except ValueError:
            raise HTTPException(422,"Check your schedule fields")
        return save_shift(db,shift,user,shift_id)


def save_shift(db,s,user,shift_id):
    if not s.name.strip() or s.starts == s.ends or any(d < 1 or d > 7 for d in s.days):
        raise HTTPException(422, "Check shift name, weekdays and times")
    if s.member is not None and not db.execute("SELECT id FROM members WHERE org=%s AND id=%s", (user["org"], s.member)).fetchone():
        raise HTTPException(422, "Unknown team member")
    if s.preset is not None and not db.execute("SELECT id FROM presets WHERE org=%s AND id=%s",(user["org"],s.preset)).fetchone():
        raise HTTPException(422,"Unknown preset")
    values = (s.member,s.name.strip(),sorted(set(s.days)),s.starts,s.ends,s.locked,s.preset)
    if shift_id is None:
        row = db.execute("INSERT INTO shifts(member,name,days,starts,ends,locked,preset,org,created_by) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id",values+(user["org"],user["id"])).fetchone()
        action = "Created shift"
    else:
        row = db.execute("UPDATE shifts SET member=%s,name=%s,days=%s,starts=%s,ends=%s,locked=%s,preset=%s WHERE org=%s AND id=%s RETURNING id",values+(user["org"],shift_id)).fetchone()
        if not row:
            raise HTTPException(404,"Shift not found")
        action = "Updated shift"
    db.execute("INSERT INTO audit(org,actor,action,shift) VALUES(%s,%s,%s,%s)",(user["org"],user["id"],action,row["id"]))
    return row


from fleet import install, boundary, Point
install(app, connect, manager, signed_in, cache)

app.mount("/", StaticFiles(directory="public", html=True), name="ui")


if __name__ == "__main__":
    org, email, role = sys.argv[1:]
    password = getpass("New password: ")
    if len(password) < 14 or len(password) > 256:
        sys.exit("Use 14 to 256 characters")
    with connect() as db:
        team = db.execute("INSERT INTO organizations(name) VALUES(%s) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id", (org,)).fetchone()
        db.execute("INSERT INTO members(org,email,password,role) VALUES(%s,%s,%s,%s)", (team["id"], email.strip().lower(), hasher.hash(password), role))
