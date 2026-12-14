# Running almanac

almanac is one container. It needs a secret, `ALMANAC_TOKEN`, and a configuration, `ALMANAC_CONFIG` (inline JSON) or `ALMANAC_CONFIG_FILE` (a path to it). It listens on `$PORT` (8080) and refuses to start without both.

The dashboard edits the configuration:

- **The place:** searched on OpenStreetMap from the browser, or the browser's location at its highest accuracy. The time zone comes from the coordinates.
- **Your height above the land around you:** typed in, plus 3 m a floor, or estimated from Open-Meteo's terrain data (the ground against the land 5–30 km to the east and west).
- **The sky:** each option described by what you see, with a link to a light-pollution map.
- **Each calendar's kinds:** off, events of their own, lines in a daily all-day event, or both. It adds and removes calendars too.

- **Weather:** leaves out the sights clouds will hide over the next three days ([doc/events.md](events.md#weather)). The server fetches Open-Meteo's cloud forecast for the place, sending it the coordinates, at most once an hour. `"weather": false` turns this off and makes almanac assume clear skies.

The page talks to two outside services from the browser, Nominatim and Open-Meteo, and its CSP allows only those. The server talks only to Open-Meteo, and only with weather on. It saves to `config.json` in `ALMANAC_DATA`, a writable directory, which almanac reads before `ALMANAC_CONFIG` from then on. Without `ALMANAC_DATA` the settings are read-only. Alignments, alarms, alerts feeds and windows are set in the JSON; saving keeps them.

## The token

The token gates everything except `/health`:

- the dashboard and `/docs`, after logging in with it (a signed cookie, valid 30 days);
- the API, as `Authorization: Bearer <token>`;
- each feed, through a key derived from it: `/feeds/<key>/<name>.ics`.

A feed URL stored in Google Calendar therefore opens that feed and nothing else. Rotating the token changes every feed URL and ends every session. Use at least 16 characters, for example `openssl rand -base64 24`.

## The configuration

Only `place` is required:

```json
{
  "place": { "name": "Bergamo", "lat": 45.69, "lon": 9.67, "tz": "Europe/Rome", "elev": 0 },
  "sky": "suburban",
  "align": [{ "bearing": 237, "name": "Via Roma", "horizon": 0 }],
  "past": 30,
  "days": 400,
  "feeds": {
    "sun": { "title": "Almanac · Sun", "events": ["sunrise", "sunset", "civil-dawn", "civil-dusk"] }
  }
}
```

| Field                 | Meaning                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `place.tz`            | An IANA time zone; descriptions use its local time                                                        |
| `place.elev`          | Metres the observer stands above the ground they see to the horizon (a tenth floor, a cliff)              |
| `sky`                 | `city`, `suburban`, `rural` or `dark`: decides which meteor showers count and whether the Milky Way shows |
| `align`               | Bearings for sun alignments; `horizon` is how high the skyline looks there, in degrees                    |
| `past`, `days`        | The feed window around today; per feed too                                                                |
| `feeds.<name>.events` | Kinds or groups (`sun`, `twilight`, `photo`, `moon`, `sky`, `year`, `all`); see `doc/events.md`           |
| `feeds.<name>.daily`  | Kinds or groups summed up in one all-day event per date instead of events of their own                    |

A feed with neither `events` nor `daily` sums up every timed kind in one all-day event a day. Without `feeds`, one feed called `almanac` carries dawn, dusk, the moon's phases, eclipses, the seasons, clock changes, facts and progress. `almanac check-config` validates a configuration and names any bad field.

## Alarms

Google Calendar drops the alarms in a subscribed feed and notifies with one default per calendar. Two ways around it:

- **Apple devices**: give a feed `"alarms": { "civil-dusk": 30, "day": "09:00" }` (minutes before each kind; a clock time for all-day events) and subscribe to it in Apple Calendar → File → New Calendar Subscription, location iCloud, with Remove Alerts off.
- **Google**: an alerts feed, `{ "mode": "alerts", "alerts": { "sunset": 30, "planets": 0 } }`, holds a reminder before each event (`🌇 Sunset in 30 min`). Set that calendar's notification to "at time of event".

## Docker

```sh
docker run -d -p 8080:8080 \
  -e ALMANAC_TOKEN="…" \
  -e ALMANAC_CONFIG_FILE=/config/almanac.json \
  -v "$PWD/almanac.json:/config/almanac.json:ro" \
  -e ALMANAC_DATA=/data -v almanac-data:/data \
  --read-only ghcr.io/mbologna/almanac
```

The image's `/data` belongs to its user (uid 1000), so a named volume mounted there is writable; almanac writes nothing else.

Serve it over HTTPS (behind Caddy, nginx or a tunnel): the session cookie is `Secure`, and calendar apps subscribe more readily to HTTPS URLs.

## Google Cloud Run

almanac fits the always-free tier: one instance, idle CPU between requests, and memory billed only while a request runs. It needs 256 MiB; the settings volume needs the second generation environment, whose least is 512 MiB. A feed takes about a second to build on its first request of the day and is cached after that.

```sh
printf %s "$(openssl rand -base64 24)" | gcloud secrets create almanac-token --data-file=-
gcloud secrets create almanac-config --data-file=almanac.json
gcloud run deploy almanac --image <region>-docker.pkg.dev/<project>/<repository>/mbologna/almanac \
  --memory 512Mi --max-instances 1 --cpu-throttling \
  --set-secrets ALMANAC_TOKEN=almanac-token:latest,/config/almanac.json=almanac-config:latest \
  --set-env-vars ALMANAC_CONFIG_FILE=/config/almanac.json,ALMANAC_DATA=/data \
  --add-volume name=data,type=cloud-storage,bucket=<bucket>,mount-options="uid=1000;gid=1000" \
  --add-volume-mount volume=data,mount-path=/data \
  --execution-environment gen2 --allow-unauthenticated
```

The bucket keeps the dashboard's settings across deploys; a few kilobytes fit Cloud Storage's free tier in `us-central1`, `us-east1` and `us-west1`.

`--allow-unauthenticated` lets calendar apps fetch the feeds; almanac checks the token itself. Cloud Run deploys images from Artifact Registry and Docker Hub, not from ghcr.io: create an Artifact Registry remote repository for `https://ghcr.io` and deploy `<region>-docker.pkg.dev/<project>/<repository>/mbologna/almanac` through it.

## Behind a proxy

almanac builds feed and subscription URLs from `X-Forwarded-Host` and `X-Forwarded-Proto`. A proxy must pass those, and for the dashboard `Cookie` and `Set-Cookie`; for the API, `Authorization`.
