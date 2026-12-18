// fc-ingest (architecture §6.1d): job records and the watch folder's sidecar metadata.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: "ingest", components: parse(readFileSync(new URL("../openapi/ingest.yaml", import.meta.url), "utf8")).components });
const sidecar = ajv.compile(JSON.parse(readFileSync(new URL("../schemas/ingest-sidecar.schema.json", import.meta.url), "utf8")));
const job = ajv.getSchema("ingest#/components/schemas/Job");
const errors = (v) => JSON.stringify(v.errors, null, 2);

const done = {
  id: "j-1", source: "watch:media", path: "Others Saw My F-Rank Talent/Season 01/S01E26.mp4", titleId: "others-saw-my-f-rank-talent-s1e26",
  status: "done", step: "publish", plan: "remux", attempts: 1, sizeBytes: 4230744185, durationSec: 7744.1,
  createdAt: "2026-12-18T06:00:00Z", updatedAt: "2026-12-18T06:00:12Z", timings: { probeMs: 140, packageMs: 9500, artworkMs: 600, catalogMs: 80 },
};

test("a finished job records its plan, title and how long each step took", () => {
  assert.ok(job(done), errors(job));
});

test("a failed job carries its error; unknown plans and statuses are rejected", () => {
  assert.ok(job({ ...done, status: "failed", step: "package", error: "ffmpeg exited 1: moov atom not found" }), errors(job));
  assert.equal(job({ ...done, plan: "transcode" }), false);
  assert.equal(job({ ...done, status: "stuck" }), false);
});

test("sidecar: any field may be overridden, series fields nest", () => {
  assert.ok(sidecar({ name: "The Crossroads", year: 2014, genres: ["Crime"], season: 1, episode: 1, series: { name: "Fargo", year: 2014, synopsis: "x" } }), errors(sidecar));
  assert.ok(sidecar({}), "an empty sidecar is allowed");
  assert.ok(sidecar({ type: "movie", name: "Sintel", year: 2010 }), errors(sidecar));
});

test("sidecar: wrong shapes are rejected, unknown keys too (typos shouldn't silently do nothing)", () => {
  assert.equal(sidecar({ year: "2014" }), false);
  assert.equal(sidecar({ episode: 0 }), false);
  assert.equal(sidecar({ type: "podcast" }), false);
  assert.equal(sidecar({ yaer: 2014 }), false);
});
