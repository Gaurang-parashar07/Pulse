# Music Web Player: Backend

Node + Express microservices behind an Nginx gateway, with MongoDB, Redis and RabbitMQ.
Every service has its own Dockerfile; one `docker-compose.yml` (outside `services/`) runs everything.

```
backend/
  docker-compose.yml
  .env.example
  gateway/            Nginx (load balancer + API gateway)
  services/
    auth/      :3001  signup, login, JWT              -> auth_db
    music/     :3002  tracks, search, audio streaming -> music_db
    social/    :3003  follow, mutuals                 -> social_db (+ Redis cache)
    profile/   :3004  profile, liked songs, playlists -> profile_db (+ Redis cache)
    playback/  :3005  publishes song.played           -> RabbitMQ
    activity/  :3006  consumes song.played, mutuals' now playing / last played -> activity_db + Redis
```

## Run

```bash
cp .env.example .env        # then set JWT_SECRET
docker compose up -d --build
docker compose ps
```

The app (React UI + API gateway) is at `http://localhost:8080` (change `GATEWAY_PORT` in `.env`).
RabbitMQ UI: `http://localhost:15672` (guest / guest).

## Frontend (React)

The Pulse web player lives in `frontend/`. In Docker it is built into the Nginx gateway so the UI and `/api/*` share the same origin (no CORS).

Local development against a running gateway:

```bash
cd frontend
npm install
npm run dev     # http://localhost:5173  (Vite proxies /api → localhost:8080)
```

The UI covers every service: signup/login (auth), catalog/search/upload/stream (music), likes/playlists/profile (profile), follow/mutuals (social), play events (playback → RabbitMQ), and friends’ now-playing / history (activity).

## Instances and scaling

Replica counts come from `.env` (`MUSIC_REPLICAS=5` etc.). To change them live:

```bash
docker compose up -d --scale music=5 --scale auth=5
```

Nginx re-resolves service names every 10 seconds, so no restart is needed.
Check load balancing: call any endpoint and look at the `X-Upstream-Addr` response
header (`curl -i ...`), or open a service `/health` through the gateway and watch `instance` change.

## Try it

```bash
# 1. sign up two users (note each "id" and "token")
curl -s -X POST localhost:8080/api/auth/signup -H 'Content-Type: application/json' \
  -d '{"username":"alice","email":"alice@test.com","password":"secret123"}'
curl -s -X POST localhost:8080/api/auth/signup -H 'Content-Type: application/json' \
  -d '{"username":"bob","email":"bob@test.com","password":"secret123"}'

A=<alice token>;  B=<bob token>;  ALICE_ID=<alice id>;  BOB_ID=<bob id>

# 2. post (upload) a song: multipart form, audio field is "audio"
curl -s -X POST localhost:8080/api/music/tracks -H "Authorization: Bearer $A" \
  -F "audio=@/path/to/song.mp3" -F "title=Demo" -F "artist=Alice"
TRACK=<track _id>
# listen: open http://localhost:8080<streamUrl from the response> in a browser
# list what everyone posted: GET /api/music/tracks    mine only: GET /api/music/my-tracks

# 3. become mutuals (both follow each other)
curl -s -X POST localhost:8080/api/social/follow/$BOB_ID   -H "Authorization: Bearer $A"
curl -s -X POST localhost:8080/api/social/follow/$ALICE_ID -H "Authorization: Bearer $B"

# 4. bob plays a song, then alice checks what her mutuals are listening to
curl -s -X POST localhost:8080/api/playback/play -H "Authorization: Bearer $B" \
  -H 'Content-Type: application/json' -d "{\"trackId\":\"$TRACK\"}"
curl -s localhost:8080/api/activity/mutuals -H "Authorization: Bearer $A"

# 5. like the track, see the profile and the Liked Songs tab
curl -s -X POST localhost:8080/api/profile/likes/$TRACK -H "Authorization: Bearer $A"
curl -s localhost:8080/api/profile/me       -H "Authorization: Bearer $A"
curl -s localhost:8080/api/profile/me/liked -H "Authorization: Bearer $A"

# 6. make a playlist and add the track
curl -s -X POST localhost:8080/api/profile/playlists -H "Authorization: Bearer $A" \
  -H 'Content-Type: application/json' -d '{"name":"Favourites"}'
curl -s -X PUT localhost:8080/api/profile/playlists/<playlist id>/tracks -H "Authorization: Bearer $A" \
  -H 'Content-Type: application/json' -d "{\"add\":[\"$TRACK\"]}"
```

## Songs

The app has no built-in catalog: every song is posted by a user. Uploads (mp3, m4a, wav, ogg, flac,
max 20 MB, change with `MAX_UPLOAD_MB`) are saved in the `music_audio` volume and stream from
`GET /api/music/stream/<file>` with Range support, so seeking works. Only the user who posted a
song can delete it (`DELETE /api/music/tracks/:id`).

## Useful commands

```bash
docker compose logs -f activity      # follow one service
docker compose restart social        # restart one service
docker compose down                  # stop (keeps data)
docker compose down -v               # stop and delete all data
```

## Notes

- Each service owns its own MongoDB database and never reads another service's database.
- Services check the JWT locally with the shared `JWT_SECRET`.
- Failed RabbitMQ messages go to the `activity.song_played.dead` dead-letter queue.
- Not included yet: WebSocket live updates (the Nginx config already forwards upgrade headers), tests, CI.
