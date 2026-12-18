// Series and episodes (architecture §6.1c) and watch progress (§4, §6.1c).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

const load = (f) => parse(readFileSync(new URL(`../openapi/${f}`, import.meta.url), "utf8"));
const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: "catalog.yaml", components: load("catalog.yaml").components });
ajv.addSchema({ $id: "progress", components: load("progress.yaml").components });
const schema = (ref) => ajv.getSchema(ref);
const errors = (v) => JSON.stringify(v.errors, null, 2);

const stream = { url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", format: "hls" };
const base = { name: "x", synopsis: "x", year: 2008, durationSec: 600, accent: "#123456" };
const series = { ...base, id: "open-movies", type: "series", series: { airing: true, seasonCount: 1, episodeCount: 3, lastReleasedAt: "2026-12-01T00:00:00Z", nextReleaseAt: "2027-01-08T17:00:00Z" } };
const episode = { ...base, id: "open-movies-s1e1", type: "episode", seriesId: "open-movies", season: 1, episode: 1, stream };

test("a series has no stream of its own; it carries a release summary", () => {
  const v = schema("catalog.yaml#/components/schemas/Title");
  assert.ok(v(series), errors(v));
  assert.ok(v({ ...series, series: { airing: false, seasonCount: 2, episodeCount: 20 } }), errors(v));
});

test("anything that isn't a series still needs a stream", () => {
  const v = schema("catalog.yaml#/components/schemas/Title");
  const { stream: _, ...noStream } = episode;
  assert.equal(v(noStream), false);
  assert.equal(v({ ...base, id: "m", type: "movie" }), false);
  assert.equal(v({ ...base, id: "m" }), false, "type defaults to movie");
});

test("an episode names its series, season and number", () => {
  const v = schema("catalog.yaml#/components/schemas/Title");
  assert.ok(v(episode), errors(v));
  for (const k of ["seriesId", "season", "episode"]) {
    const { [k]: _, ...missing } = episode;
    assert.equal(v(missing), false, `episode without ${k}`);
  }
  assert.equal(v({ ...episode, season: 0 }), true, "season 0 holds specials");
  assert.equal(v({ ...episode, episode: 0 }), false);
});

test("availability windows are timestamps", () => {
  const v = schema("catalog.yaml#/components/schemas/Title");
  assert.ok(v({ ...episode, availableFrom: "2027-01-08T17:00:00Z", availableUntil: "2028-01-08T17:00:00Z" }), errors(v));
  assert.equal(v({ ...episode, availableFrom: "next friday" }), false);
});

test("the series fixture is a valid series page and season", () => {
  const fx = JSON.parse(readFileSync(new URL("../fixtures/series.json", import.meta.url), "utf8"));
  const page = schema("catalog.yaml#/components/schemas/SeriesPage");
  assert.ok(page(fx.page), errors(page));
  const season = schema("catalog.yaml#/components/schemas/Season");
  for (const s of fx.seasons) assert.ok(season(s), errors(season));
  const eps = fx.seasons.flatMap((s) => s.episodes);
  assert.ok(eps.every((e) => e.seriesId === fx.page.series.id), "every episode belongs to the series");
  assert.deepEqual(eps.map((e) => e.episode), [...eps.map((e) => e.episode)].sort((a, b) => a - b), "in episode order");
  assert.equal(fx.page.series.series.episodeCount, eps.length);
});

test("watch progress: a position report, and the episode to play next", () => {
  const put = schema("progress#/components/schemas/ProgressReport");
  assert.ok(put({ positionSec: 312.5, durationSec: 888 }), errors(put));
  assert.equal(put({ positionSec: -1, durationSec: 888 }), false);
  const next = schema("progress#/components/schemas/NextEpisode");
  assert.ok(next({ titleId: "open-movies-s1e2", resumeSec: 0, reason: "next" }), errors(next));
  assert.ok(next({ titleId: "open-movies-s1e1", resumeSec: 312.5, reason: "resume" }), errors(next));
  assert.equal(next({ titleId: "x", resumeSec: 0, reason: "recommended" }), false, "progress never recommends");
});

test("progress: a device registers and gets a token; positions are reported with it", () => {
  const spec = parse(readFileSync(new URL("../openapi/progress.yaml", import.meta.url), "utf8"));
  const reg = spec.paths["/v1/devices"]?.post;
  assert.ok(reg, "POST /v1/devices exists");
  assert.deepEqual(reg.security, [], "registering needs no token (it's how a device gets one)");
  const v = schema("progress#/components/schemas/DeviceToken");
  assert.ok(v({ token: "v1.abc.def" }), errors(v));
  assert.equal(v({}), false);
});
