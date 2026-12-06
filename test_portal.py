"""Run against an isolated Compose stack with the portal already started."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier
from http.client import HTTPConnection
import json
import os
from secrets import token_urlsafe
import unittest

from shapely.geometry import Point
from fleet import boundary
from server import connect, hasher


class PortalIntegration(unittest.TestCase):
    def test_sensitive_validation_response(self):
        status, body, _ = self.request("POST", "/api/login", {
            "email": "validation@example.invalid", "password": token_urlsafe(300),
        })
        self.assertEqual(status, 422)
        self.assertEqual(body, {"detail": "Please check your entries and try again."})

    def request(self, method, path, payload=None, cookie="", origin=None, bearer=None):
        conn = HTTPConnection("web", 8000, timeout=10)
        headers = {"Content-Type": "application/json", "Cookie": cookie,
                   "Origin": origin or "https://" + os.environ["PORTAL_DOMAIN"]}
        if bearer:
            headers["Authorization"] = "Bearer " + bearer
        conn.request(method, path, json.dumps(payload) if payload else None, headers)
        response = conn.getresponse()
        status, cookie = response.status, response.getheader("Set-Cookie", "").split(";")[0]
        body = response.read()
        conn.close()
        return status, json.loads(body) if body else None, cookie

    def test_tenant_isolation_and_overnight_assignment(self):
        password = token_urlsafe(32)
        emails = []
        ids = []
        orgs = []
        try:
            with connect() as db:
                for _ in range(2):
                    name = "integration-" + token_urlsafe(10)
                    org = db.execute("INSERT INTO organizations(name) VALUES(%s) RETURNING id", (name,)).fetchone()["id"]
                    email = name.lower() + "@example.invalid"
                    member = db.execute("INSERT INTO members(org,email,password,role) VALUES(%s,%s,%s,'manager') RETURNING id",
                                        (org,email,hasher.hash(password))).fetchone()["id"]
                    emails.append(email)
                    ids.append(member)
                    orgs.append(org)
            cookies = []
            for email in emails:
                status, _, cookie = self.request("POST","/api/login",{"email": email,"password":password})
                self.assertEqual(status,200)
                cookies.append(cookie)
            shift = dict(name="Night shift",days=[6],starts="20:00",ends="04:00",member=ids[0],locked=True)
            self.assertEqual(self.request("POST","/api/shifts",shift,cookies[0], "https://unrelated.invalid")[0],403)
            self.assertEqual(self.request("POST","/api/shifts",shift,cookies[1])[0],422)
            self.assertEqual(self.request("POST","/api/shifts",shift,cookies[0])[0],201)
            license_data = {"name":"Test license","member":ids[0],"expires":"2099-12-31","seats":2}
            plan={"seats":2,"devices_per_member":2,"expires":"2099-12-31"}
            self.assertEqual(self.request("POST","/api/licenses",license_data,cookies[0])[0],403)
            self.assertEqual(self.request("POST","/api/plan",plan,cookies[0])[0],403)
            with connect() as db:
                db.execute("UPDATE members SET role='super_admin' WHERE id=%s",(ids[0],))
            self.assertEqual(self.request("POST","/api/plan",plan,cookies[0])[0],200)
            with connect() as db:
                db.execute("UPDATE members SET role='manager' WHERE id=%s",(ids[0],))
            self.assertEqual(self.request("POST","/api/licenses",dict(license_data,expires="2100-01-01"),cookies[0])[0],422)
            self.assertEqual(self.request("POST","/api/licenses",license_data,cookies[0])[0],201)
            with connect() as db:
                others=[db.execute("INSERT INTO members(org,email,password,role) VALUES(%s,%s,%s,'operator') RETURNING id",(orgs[0],token_urlsafe(12)+"@example.invalid","disabled")).fetchone()["id"] for _ in range(4)]
            barrier=Barrier(4)
            def allocate(member):
                barrier.wait(timeout=10)
                return self.request("POST","/api/licenses",dict(license_data,member=member),cookies[0])[0]
            with ThreadPoolExecutor(max_workers=4) as pool:
                self.assertEqual(sorted(pool.map(allocate,others)),[201,409,409,409])
            first_board = self.request("GET","/api/board",cookie=cookies[0])[1]
            lid = next(l["id"] for l in first_board["licenses"] if l["member"]==ids[0])
            self.assertEqual(first_board["shifts"][0]["name"],shift["name"])
            base = f"/api/licenses/{lid}"
            self.assertEqual(self.request("POST",base+"/devices",{"name":"Foreign device"},cookies[1])[0],422)
            gate = Barrier(6)
            def register(i):
                gate.wait(timeout=10)
                return self.request("POST",base+"/devices",{"name":f"Device {i}"},cookies[0])
            with ThreadPoolExecutor(max_workers=6) as clients:
                attempts=list(clients.map(register,range(6)))
            self.assertEqual(sorted(x[0] for x in attempts),[201,201,409,409,409,409])
            tokens=[body["token"] for status,body,_ in attempts if status==201]
            self.assertEqual(len(set(tokens)),2)
            def heartbeat(token):
                return self.request("POST","/api/device/heartbeat",bearer=token)[0]
            versioned=self.request("POST","/api/v1/client/heartbeat",bearer=tokens[0])
            self.assertEqual(versioned[0],200)
            self.assertIn("active_shift",versioned[1])
            with ThreadPoolExecutor(max_workers=2) as clients:
                self.assertEqual(list(clients.map(heartbeat,tokens)),[200,200])
                devices=self.request("GET","/api/board",cookie=cookies[0])[1]["devices"]
                self.assertEqual(len(devices),2)
                self.assertTrue(all(device["seen"] for device in devices))
                with connect() as db:
                    db.execute("UPDATE paid_plans SET expires=DATE '2000-01-01' WHERE org=%s",(orgs[0],))
                self.assertEqual(heartbeat(tokens[0]),403)
                self.assertEqual(self.request("POST",base+"/devices",{"name":"Expired"},cookies[0])[0],422)
                self.assertEqual(self.request("POST","/api/licenses",license_data,cookies[0])[0],403)
                with connect() as db:
                    db.execute("UPDATE paid_plans SET expires=DATE '2099-12-31' WHERE org=%s",(orgs[0],))
                revoke_device = f"/api/devices/{devices[0]['id']}/revoke"
                self.assertEqual(self.request("POST",revoke_device,cookie=cookies[1])[0],404)
                self.assertEqual(self.request("POST",revoke_device,cookie=cookies[0])[0],200)
                self.assertEqual(self.request("POST",revoke_device,cookie=cookies[0])[0],200)
                self.assertEqual(sorted(clients.map(heartbeat,tokens)),[200,403])
                with connect() as db:
                    db.execute("UPDATE licenses SET max_device_resets=0 WHERE id=%s",(lid,))
                self.assertEqual(self.request("POST",base+"/devices",{"name":"Over quota"},cookies[0])[0],409)
                with connect() as db:
                    db.execute("UPDATE licenses SET max_device_resets=1 WHERE id=%s",(lid,))
                status, replacement, _ = self.request("POST",base+"/devices",{"name":"Replacement"},cookies[0])
                self.assertEqual(status,201)
                self.assertEqual(heartbeat(replacement["token"]),200)
                self.assertEqual(self.request("POST",base+"/revoke",cookie=cookies[1])[0],404)
                self.assertEqual(self.request("POST",base+"/revoke",cookie=cookies[0])[0],200)
                self.assertEqual(list(clients.map(heartbeat,tokens)),[403,403])
                self.assertEqual(heartbeat(replacement["token"]),403)
            print("6 concurrent registrations: 2 accepted, 4 capacity conflicts. Both heartbeats accepted before revocation and denied afterwards.")
            for point, expected in [([25.2854,51.5310],201),([25.8,50.75],422),([20.0,51.5],422)]:
                self.assertEqual(self.request("POST","/api/presets",{"name":"Boundary check","points":[point]},cookies[0])[0],expected)
            crossing = [[25.41, 50.76], [25.49, 50.84]]
            self.assertTrue(all(boundary.covers(Point(lon, lat)) for lat, lon in crossing))
            status, body, _ = self.request("POST", "/api/presets",
                {"name": "Route crossing the Qatar boundary", "points": crossing}, cookies[0])
            self.assertEqual(status, 422)
            self.assertEqual(body["detail"], "Place or route leaves the Qatar boundary")
            for index, cookie in enumerate(cookies):
                status, board, _ = self.request("GET","/api/board",cookie=cookie)
                self.assertEqual(status,200)
                self.assertEqual(len(board["shifts"]),1-index)
                self.assertEqual(len(board["audit"]),10*(1-index))
                self.assertEqual({m["id"] for m in board["members"]},{ids[index], *(others if index==0 else [])})
                self.request("POST","/api/logout",cookie=cookie)
                self.assertEqual(self.request("GET","/api/board",cookie=cookie)[0],401)
            with connect() as db:
                db.execute("UPDATE members SET role='operator' WHERE id=%s",(ids[0],))
            operator=self.request("POST","/api/login",{"email":emails[0],"password":password})[2]
            board=self.request("GET","/api/board",cookie=operator)[1]
            self.assertEqual(board["role"],"operator")
            self.assertNotIn("licenses",board)
            sid=board["shifts"][0]["id"]
            self.assertEqual(self.request("POST",f"/api/shifts/{sid}/pause",cookie=operator)[0],403)
            with connect() as db:
                db.execute("UPDATE shifts SET locked=false WHERE id=%s",(sid,))
            self.assertEqual(self.request("POST",f"/api/shifts/{sid}/pause",cookie=operator)[0],200)
            self.assertIsNotNone(self.request("GET","/api/board",cookie=operator)[1]["shifts"][0]["paused_until"])
            self.assertEqual(self.request("POST",f"/api/shifts/{sid}/resume",cookie=operator)[0],200)
            resumed=self.request("GET","/api/board",cookie=operator)[1]["shifts"][0]
            self.assertIsNone(resumed["paused_until"])
            self.assertIsNotNone(resumed["resume_at"])
            self.assertEqual(self.request("POST","/api/licenses",license_data,operator)[0],403)
            captured = datetime.now(timezone.utc)
            reading = dict(latitude=25.2854, longitude=51.531, accuracy_m=12,
                           captured_at=captured.isoformat())
            self.assertEqual(self.request("POST","/api/check-ins",dict(reading,latitude=91),operator)[0],422)
            old = dict(reading,captured_at=(captured-timedelta(minutes=10)).isoformat())
            self.assertEqual(self.request("POST","/api/check-ins",old,operator)[0],422)
            self.assertEqual(self.request("POST","/api/check-ins",reading,operator)[0],201)
            self.assertEqual(self.request("POST","/api/check-ins",reading,operator)[0],409)
            other=self.request("POST","/api/login",{"email":emails[1],"password":password})[2]
            self.assertEqual(self.request("GET","/api/board",cookie=other)[1]["check_ins"],[])
            operator_board=self.request("GET","/api/board",cookie=operator)[1]
            self.assertEqual(operator_board["last_checkin"]["latitude"],reading["latitude"])
            self.assertNotIn("check_ins",operator_board)
            withdrawal={"received_at":operator_board["last_checkin"]["received_at"]}
            self.assertEqual(self.request("POST","/api/check-ins/withdraw",withdrawal,other)[0],403)
            self.assertEqual(self.request("POST","/api/check-ins/withdraw",
                {"received_at":old["captured_at"]},operator)[0],409)
            self.assertEqual(self.request("POST","/api/check-ins/withdraw",withdrawal,operator)[0],200)
            self.assertIsNone(self.request("GET","/api/board",cookie=operator)[1]["last_checkin"])
            schedules="/api/v1/client/schedules"
            self.assertEqual(self.request("GET",schedules,cookie=operator)[0],200)
            personal=dict(name="Personal",days=[6],starts="20:00",ends="04:00")
            self.assertEqual(self.request("POST",schedules,personal,operator)[0],403)
            with connect() as db:
                db.execute("UPDATE licenses SET revoked=false,allow_self_schedule=true WHERE id=%s",(lid,))
            status, created, _=self.request("POST",schedules,personal,operator)
            self.assertEqual(status,201)
            path=f"{schedules}/{created['id']}"
            self.assertEqual(self.request("PUT",path,dict(personal,name="Edited"),operator)[0],200)
            self.assertEqual(self.request("PATCH",path,{"ends":"05:00"},operator)[0],200)
            self.assertEqual(self.request("PATCH",path,{"locked":True},operator)[0],422)
            with connect() as db:
                db.execute("UPDATE shifts SET locked=true WHERE id=%s",(created["id"],))
            self.assertEqual(self.request("DELETE",path,cookie=operator)[0],404)
            with connect() as db:
                db.execute("UPDATE shifts SET locked=false WHERE id=%s",(created["id"],))
            self.assertEqual(self.request("DELETE",path,cookie=operator)[0],200)
            event="/api/v1/client/security/event"
            self.assertEqual(self.request("POST",event,{"event":"CLIENT_RESTART"},operator)[0],200)
            self.assertEqual(self.request("POST",event,{"event":"CLIENT_RESTART"},operator)[0],429)
            catalogue=dict(code="TEST_"+str(orgs[0]),name="Fleet",price_qar="99.95",duration_days=30,devices_per_member=2)
            self.assertEqual(self.request("POST","/api/v1/plans",catalogue,other)[0],403)
            with connect() as db:
                db.execute("UPDATE members SET role='super_admin' WHERE id=%s",(ids[1],))
            self.assertEqual(self.request("POST","/api/v1/plans",catalogue,other)[0],200)
            self.assertEqual(self.request("POST","/api/plan",dict(plan,catalogue_code=catalogue["code"]),other)[0],200)
            applied=self.request("GET","/api/board",cookie=other)[1]["paid_plan"]
            self.assertEqual(str(applied["price_qar"]),"99.95")
            with connect() as db:
                db.execute("UPDATE organizations SET status='SUSPENDED' WHERE id=%s",(orgs[0],))
            self.assertEqual(self.request("GET",schedules,cookie=operator)[0],401)
            self.assertEqual(heartbeat(replacement["token"]),403)
        finally:
            with connect() as db:
                for org in orgs:
                    db.execute("DELETE FROM devices WHERE license IN (SELECT id FROM licenses WHERE org=%s)",(org,))
                    for table in ("audit","shifts","presets","licenses","members"):
                        db.execute("DELETE FROM " + table + " WHERE org=%s",(org,))
                    db.execute("DELETE FROM organizations WHERE id=%s",(org,))
                if orgs:
                    db.execute("DELETE FROM subscription_plans WHERE code=%s",("TEST_"+str(orgs[0]),))


if __name__ == "__main__":
    unittest.main()
