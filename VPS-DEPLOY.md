# AnyDoor VPS deployment

Transfer the contents of the generated release folder to a dedicated directory on the Linux VPS. Keep the root filenames in place so Docker Compose and the Dockerfile can find their inputs. The VPS needs Docker Engine with the Compose plugin and a public hostname pointed to it. Allow inbound TCP 80 and 443 for Caddy. PostgreSQL and Redis use the private Compose network.

## Start the portal

Set the public hostname without a scheme or trailing slash. Generate a fresh database password on the VPS.

```bash
umask 077
cp -n .env.example .env
chmod 600 .env
openssl rand -hex 32
```

Edit `.env` and set both values. Preserve the database password across redeployments with the same database volume. From the release directory:

```bash
docker compose config --quiet
docker compose up --build -d --wait
docker compose ps
docker compose logs --tail=50 proxy web
```

Open the configured HTTPS hostname and check `/api/health` over public HTTPS. Provision the first Super Admin using a real administrative email and a unique password entered at the prompt.

```bash
docker compose exec web python server.py "Your Organization" admin@example.com super_admin
```

Use the same command with roles `manager` and `operator` to provision users. The Super Admin can set a paid plan. The Manager can then assign a license, route and shift.

## Android client

Build the Android client with the public portal URL, including the trailing slash. Run this from an Android build machine with Android API 35, build tools 35.0.0 and Java installed.

```bash
PORTAL_URL=https://portal.example.com/ ANDROID_HOME=/path/to/android-sdk bash android/build.sh
```

The output is `android/out/anydoor-unsigned.apk`. Sign it with your release key before distribution. Keep the signing key outside the release folder. The Android source is included for this separate build and is not required to start the VPS containers.

## Release checks

- Sign in over the public domain as Super Admin, Manager and Operator. Verify that an Operator can see the assigned route.
- Generate a one-time pairing code and check that the same phone’s Last contact advances over both Wi-Fi and cellular data.
- Back up PostgreSQL to protected off-host storage and restore a copy to a separate database. See the current outstanding checks in [PRODUCT-TODO.md](PRODUCT-TODO.md).

To show the deployed commit in the portal Diagnostics page, set `APP_BUILD` to the current short Git SHA when starting the web container. Keep the same Compose files and domain previously used on the host.

This package starts with a fresh database on a new VPS. It does not contain the local demo accounts, staging certificates or a database export. A data migration, if needed, is a separate operation.
