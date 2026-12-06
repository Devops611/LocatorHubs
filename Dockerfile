FROM node:24-alpine AS ui
WORKDIR /ui
RUN npm install --global pnpm@11.25.0
COPY ui/package.json ui/pnpm-lock.yaml ui/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY data/qatar.geojson /data/qatar.geojson
COPY ui .
RUN ./node_modules/.bin/esbuild --loader:.geojson=json main.jsx --bundle --minify --outfile=public/app.js && ./node_modules/.bin/tailwindcss -i styles.css -o public/styles.css --content "./*.jsx" --minify
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir fastapi==0.115.12 uvicorn==0.34.3 "psycopg[binary]==3.2.9" redis==6.2.0 argon2-cffi==25.1.0 shapely==2.1.2
COPY data/qatar.geojson data/qatar.geojson
COPY road_planner.py server.py schema.sql fleet.py fleet.sql ./
COPY --from=ui /ui/public public
USER 65534:65534
CMD ["uvicorn","server:app","--host","0.0.0.0","--port","8000","--no-access-log"]
