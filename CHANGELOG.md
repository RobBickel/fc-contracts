# Changelog

## 0.3.1 (2026-12-18)

`progress.yaml` 0.2.0 (additive): `POST /v1/devices` registers a device and returns its token, the account until
viewer accounts exist (decision 005); local port 8096 (8093 is the stream host's).

## 0.3.0 (2026-12-18)

Added (no breaking changes): `ingest.yaml` (fc-ingest's job status API and scan trigger) and
`schemas/ingest-sidecar.schema.json` (watch-folder metadata overrides), architecture §6.1d.

## 0.2.0 (2026-12-17)

Series and episodes (architecture §6.1c), availability windows, watch progress.

**Breaking (catalog.yaml):** `Title.stream` is no longer required for `type: series` (a series has no stream of its
own). Clients must not assume every title in a rail is directly playable: opening a series plays the episode chosen by
`progress.yaml` `GET /v1/progress/series/{id}/next`, or the first episode.

Added:
- `Title`: `seriesId`, `season`, `episode` (required for episodes), `availableFrom` / `availableUntil`, and the
  read-only `series` summary (`airing`, counts, `lastReleasedAt`, `nextReleaseAt`).
- `GET /v1/series/{id}` and `GET /v1/series/{id}/seasons/{season}`; responses' `max-age` never runs past the next
  scheduled release.
- Admin: `type` filter takes a list, `seriesId` filter, `episode` sort, `scheduled` on title records, 409 for a
  duplicate season and episode number.
- Admin: `GET /admin/v1/series/{id}/seasons` (counts by release state) and a `season` filter.
- `progress.yaml`: per-viewer position, next episode (`first`, `resume`, `next`, `caught_up`), delete all.
- `fixtures/series.json`: a test series built from the open movies.

## 0.1.0

Catalog, catalog admin, DRM and QoE ingest APIs; QoE event schema; home fixture.
