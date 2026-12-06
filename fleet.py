from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import secrets
import json
from pathlib import Path
from shapely.geometry import shape, Point, LineString
from shapely.ops import unary_union

features = json.loads(Path("data/qatar.geojson").read_text(encoding="utf-8-sig"))["features"]
boundary = unary_union([shape(feature["geometry"]) for feature in features])

from fastapi import Depends, HTTPException, Header, Request, Response
from psycopg.types.json import Jsonb
from pydantic import AwareDatetime, BaseModel, Field


class Preset(BaseModel):
    name: str = Field(min_length=1,max_length=120)
    points: list[tuple[float,float]] = Field(min_length=1,max_length=100)


class License(BaseModel):
    name: str = Field(min_length=1,max_length=120)
    member: int
    expires: date
    seats: int = Field(ge=1,le=1000)


class PaidPlan(BaseModel):
    seats: int = Field(ge=1,le=100000)
    devices_per_member: int = Field(ge=1,le=1000)
    expires: date


class PairingCode(BaseModel):
    code: str = Field(min_length=24,max_length=64)


class Device(BaseModel):
    name: str = Field(min_length=1,max_length=100)


class LiveSession(BaseModel):
    session: str = Field(min_length=32,max_length=64)


class LiveReading(LiveSession):
    latitude: float = Field(ge=-90,le=90)
    longitude: float = Field(ge=-180,le=180)
    accuracy_m: float = Field(ge=0,le=100000)
    captured_at: AwareDatetime


def install(app, connect, manager, signed_in, cache):
    def record(db,user,action):
        db.execute("INSERT INTO audit(org,actor,action) VALUES(%s,%s,%s)",(user["org"],user["id"],action))

    @app.post("/api/presets",status_code=201)
    def preset(data: Preset,user=Depends(manager)):
        if any(not (24.45 <= lat <= 26.20 and 50.70 <= lon <= 51.65) for lat,lon in data.points):
            raise HTTPException(422,"Waypoint outside configured Qatar bounds")
        coordinates = [(lon,lat) for lat,lon in data.points]
        geometry = Point(coordinates[0]) if len(coordinates)==1 else LineString(coordinates)
        if not boundary.covers(geometry):
            raise HTTPException(422,"Place or route leaves the Qatar boundary")
        with connect() as db:
            db.execute("INSERT INTO presets(org,name,points) VALUES(%s,%s,%s)",(user["org"],data.name,Jsonb(data.points)))
            record(db,user,"Created preset " + data.name)
        return {"ok":True}

    @app.post("/api/plan")
    def set_plan(data: PaidPlan,user=Depends(manager)):
        if user["role"] != "super_admin":
            raise HTTPException(403,"Platform administrator required")
        with connect() as db:
            db.execute("SELECT id FROM organizations WHERE id=%s FOR UPDATE",(user["org"],))
            usage=db.execute("""SELECT count(*) AS seats, coalesce(max(seats),0) AS devices
                FROM licenses WHERE org=%s AND NOT revoked
                AND expires >= (now() AT TIME ZONE 'Asia/Qatar')::date""",(user["org"],)).fetchone()
            if usage["seats"] > data.seats or usage["devices"] > data.devices_per_member:
                raise HTTPException(409,"Release existing allocations before reducing capacity")
            db.execute("""INSERT INTO paid_plans(org,seats,devices_per_member,expires) VALUES(%s,%s,%s,%s)
                ON CONFLICT(org) DO UPDATE SET seats=excluded.seats,devices_per_member=excluded.devices_per_member,expires=excluded.expires""",
                (user["org"],data.seats,data.devices_per_member,data.expires))
            record(db,user,f"Set plan: {data.seats} seats through {data.expires}")
        return {"ok":True}

    @app.post("/api/licenses",status_code=201)
    def issue(data: License,user=Depends(manager)):
        with connect() as db:
            db.execute("SELECT id FROM organizations WHERE id=%s FOR UPDATE",(user["org"],))
            plan=db.execute("SELECT *, (now() AT TIME ZONE 'Asia/Qatar')::date AS today FROM paid_plans WHERE org=%s",(user["org"],)).fetchone()
            if not plan or plan["expires"] < plan["today"]:
                raise HTTPException(403,"An active paid plan is required")
            if not plan["today"] <= data.expires <= plan["expires"] or data.seats > plan["devices_per_member"]:
                raise HTTPException(422,"License exceeds plan dates or device allowance")
            usage=db.execute("""SELECT count(*) AS seats, count(*) FILTER(WHERE member=%s) AS assigned
                FROM licenses WHERE org=%s AND NOT revoked AND expires >= %s""",(data.member,user["org"],plan["today"])).fetchone()
            if usage["seats"] >= plan["seats"] or usage["assigned"]:
                raise HTTPException(409,"Seat unavailable or member already assigned")
            if not db.execute("SELECT id FROM members WHERE org=%s AND id=%s",(user["org"],data.member)).fetchone():
                raise HTTPException(422,"Unknown member")
            db.execute("INSERT INTO licenses(org,name,member,expires,seats) VALUES(%s,%s,%s,%s,%s)",(user["org"],data.name,data.member,data.expires,data.seats))
            record(db,user,"Issued license " + data.name)
        return {"ok":True}

    @app.post("/api/licenses/{lid}/revoke")
    def revoke(lid:int,user=Depends(manager)):
        with connect() as db:
            row=db.execute("UPDATE licenses SET revoked=true WHERE org=%s AND id=%s AND NOT revoked RETURNING name",(user["org"],lid)).fetchone()
            if not row:
                raise HTTPException(404,"Active license not found")
            record(db,user,"Revoked license " + row["name"])
        return {"ok":True}

    @app.post("/api/licenses/{lid}/devices",status_code=201)
    def bind(lid:int,data:Device,user=Depends(manager)):
        with connect() as db:
            row=db.execute("SELECT seats FROM licenses WHERE id=%s AND org=%s AND EXISTS (SELECT 1 FROM paid_plans p WHERE p.org=licenses.org AND p.expires >= (now() AT TIME ZONE 'Asia/Qatar')::date) AND NOT revoked AND expires >= (now() AT TIME ZONE 'Asia/Qatar')::date FOR UPDATE",(lid,user["org"])).fetchone()
            if not row:
                raise HTTPException(422,"License unavailable")
            count=db.execute("SELECT count(*) AS n FROM devices WHERE license=%s AND NOT revoked",(lid,)).fetchone()["n"]
            if count >= row["seats"]:
                raise HTTPException(409,"Device limit reached")
            token=secrets.token_urlsafe(32)
            db.execute("INSERT INTO devices(license,name,secret_hash) VALUES(%s,%s,%s)",(lid,data.name,sha256(token.encode()).hexdigest()))
            record(db,user,"Registered device " + data.name)
        return {"token":token}

    @app.post("/api/devices/{device_id}/revoke")
    def revoke_device(device_id: int, user=Depends(manager)):
        with connect() as db:
            license_row = db.execute("""SELECT l.id FROM licenses l
                JOIN devices d ON d.license=l.id WHERE d.id=%s AND l.org=%s
                FOR UPDATE OF l""", (device_id, user["org"])).fetchone()
            if not license_row:
                raise HTTPException(404, "Device not found")
            device = db.execute("""UPDATE devices SET revoked=true
                WHERE id=%s AND license=%s AND NOT revoked RETURNING name""",
                (device_id, license_row["id"])).fetchone()
            if device:
                record(db, user, "Revoked device " + device["name"])
        return {"ok": True}

    @app.post("/api/licenses/{lid}/pairing")
    def pairing(lid:int,data:Device,user=Depends(manager)):
        with connect() as db:
            row=db.execute("""SELECT l.id FROM licenses l JOIN members m ON m.id=l.member
                JOIN paid_plans p ON p.org=l.org WHERE l.id=%s AND l.org=%s AND m.role='operator'
                AND NOT l.revoked AND least(p.expires,l.expires)>=(now() AT TIME ZONE 'Asia/Qatar')::date
                FOR UPDATE OF l""",(lid,user["org"])).fetchone()
            if not row:
                raise HTTPException(422,"An active operator license is required")
            code=secrets.token_urlsafe(18)
            db.execute("""INSERT INTO phone_pairings VALUES(%s,%s,%s,now()+interval '10 minutes')
                ON CONFLICT(license) DO UPDATE SET code_hash=excluded.code_hash,name=excluded.name,expires=excluded.expires""",
                (lid,sha256(code.encode()).hexdigest(),data.name.strip() or "Android phone"))
        return {"code":code}

    @app.post("/api/device/connect")
    def connect_phone(data: PairingCode,res: Response,user=Depends(signed_in)):
        if user["role"]!="operator":
            raise HTTPException(403,"Operator access required")
        digest=sha256(data.code.strip().encode()).hexdigest()
        with connect() as db:
            row=db.execute("""SELECT l.id,l.seats FROM licenses l JOIN phone_pairings c ON c.license=l.id
                JOIN paid_plans p ON p.org=l.org WHERE c.code_hash=%s AND l.org=%s AND l.member=%s
                AND NOT l.revoked AND least(p.expires,l.expires)>=(now() AT TIME ZONE 'Asia/Qatar')::date
                FOR UPDATE OF l""",(digest,user["org"],user["id"])).fetchone()
            if not row:
                raise HTTPException(403,"Invalid or expired pairing code")
            code=db.execute("DELETE FROM phone_pairings WHERE license=%s AND code_hash=%s AND expires>clock_timestamp() RETURNING name",(row["id"],digest)).fetchone()
            if not code:
                raise HTTPException(403,"Invalid or expired pairing code")
            count=db.execute("SELECT count(*) AS n FROM devices WHERE license=%s AND NOT revoked",(row["id"],)).fetchone()
            if count["n"]>=row["seats"]:
                raise HTTPException(409,"Device limit reached")
            token=secrets.token_urlsafe(32)
            db.execute("INSERT INTO devices(license,name,secret_hash) VALUES(%s,%s,%s)",(row["id"],code["name"],sha256(token.encode()).hexdigest()))
            record(db,user,"Connected phone "+code["name"])
        res.set_cookie("phone",token,max_age=31536000,httponly=True,secure=True,samesite="strict",path="/api/device/app-heartbeat")
        return {"ok":True}

    @app.post("/api/device/app-heartbeat")
    def app_heartbeat(req:Request,user=Depends(signed_in)):
        token=req.cookies.get("phone")
        if not token or user["role"]!="operator":
            raise HTTPException(403,"Connect this phone first")
        return touch(token,user["id"],user["org"])

    def live_device(req, user, *, stopping=False):
        token = req.cookies.get("phone")
        if not token or user["role"] != "operator":
            raise HTTPException(403, "Connect this phone first")
        with connect() as db:
            row = db.execute("""SELECT d.id FROM devices d
                JOIN licenses l ON l.id=d.license LEFT JOIN paid_plans p ON p.org=l.org
                WHERE d.secret_hash=%s AND l.org=%s AND l.member=%s
                AND (%s OR (NOT d.revoked AND NOT l.revoked AND
                    p.expires >= (now() AT TIME ZONE 'Asia/Qatar')::date AND
                    l.expires >= (now() AT TIME ZONE 'Asia/Qatar')::date))""",
                (sha256(token.encode()).hexdigest(), user["org"], user["id"], stopping)).fetchone()
        if not row:
            raise HTTPException(403, "Device access denied")
        return f"live-gps:{row['id']}"

    @app.post("/api/device/app-heartbeat/live/start")
    def live_start(req: Request, user=Depends(signed_in)):
        key = live_device(req, user)
        session = secrets.token_urlsafe(32)
        cache.setex(key, 60, json.dumps({"session": session}))
        return {"session": session}

    @app.post("/api/device/app-heartbeat/live/sample")
    def live_sample(data: LiveReading, req: Request, user=Depends(signed_in)):
        age = datetime.now(timezone.utc) - data.captured_at
        if not timedelta(seconds=-10) <= age <= timedelta(seconds=30):
            raise HTTPException(422, "Get a fresh location reading")
        key = live_device(req, user)
        sample = data.model_dump(mode="json", exclude={"session"})
        sample["captured_at"] = data.captured_at.astimezone(timezone.utc).isoformat(timespec="microseconds")
        result = cache.eval("""local value = redis.call('GET', KEYS[1])
            if not value then return 0 end
            local state = cjson.decode(value)
            if state.session ~= ARGV[1] then return 0 end
            local sample = cjson.decode(ARGV[2])
            if state.sample and state.sample.captured_at >= sample.captured_at then return 2 end
            state.sample = sample
            redis.call('SETEX', KEYS[1], 45, cjson.encode(state))
            return 1""", 1, key, data.session, json.dumps(sample))
        if not result:
            raise HTTPException(409, "Live sharing expired. Start again.")
        return {"ok": True}

    @app.post("/api/device/app-heartbeat/live/stop")
    def live_stop(data: LiveSession, req: Request, user=Depends(signed_in)):
        key = live_device(req, user, stopping=True)
        cache.eval("""local value = redis.call('GET', KEYS[1])
            if value and cjson.decode(value).session == ARGV[1] then redis.call('DEL', KEYS[1]) end""",
            1, key, data.session)
        return {"ok": True}

    @app.get("/api/live-gps")
    def live_map(user=Depends(signed_in)):
        if user["role"] != "manager":
            raise HTTPException(403, "Manager access required")
        with connect() as db:
            devices = db.execute("""SELECT d.id,d.name,m.email FROM devices d
                JOIN licenses l ON l.id=d.license JOIN members m ON m.id=l.member
                JOIN paid_plans p ON p.org=l.org WHERE l.org=%s AND NOT d.revoked AND NOT l.revoked
                AND least(p.expires,l.expires)>=(now() AT TIME ZONE 'Asia/Qatar')::date
                ORDER BY d.id""", (user["org"],)).fetchall()
        if not devices:
            return []
        values = cache.mget([f"live-gps:{device['id']}" for device in devices])
        readings = []
        for device, value in zip(devices, values):
            if value and (sample := json.loads(value).get("sample")):
                readings.append({**device, **sample})
        return readings

    @app.post("/api/device/heartbeat")
    def heartbeat(authorization:str=Header(max_length=256)):
        if not authorization.startswith("Bearer "):
            raise HTTPException(401,"Device credential required")
        return touch(authorization[7:],None,None)

    def touch(token,member,org):
        key=sha256(token.encode()).hexdigest()
        with connect() as db:
            row=db.execute("""UPDATE devices d SET seen=now() FROM licenses l JOIN paid_plans p ON p.org=l.org
                WHERE p.expires >= (now() AT TIME ZONE 'Asia/Qatar')::date AND d.license=l.id
                AND NOT d.revoked AND NOT l.revoked AND l.expires >= (now() AT TIME ZONE 'Asia/Qatar')::date AND d.secret_hash=%s
                AND (%s::bigint IS NULL OR (l.member=%s AND l.org=%s)) RETURNING d.seen""",
                (key,member,member,org)).fetchone()
            if not row:
                raise HTTPException(403,"Device access denied")
        return {"ok":True,"seen":row["seen"]}
