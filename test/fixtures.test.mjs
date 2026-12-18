// The fixture every client develops against must satisfy the OpenAPI schema it claims to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

const spec = parse(readFileSync(new URL("../openapi/catalog.yaml", import.meta.url), "utf8"));
const home = JSON.parse(readFileSync(new URL("../fixtures/home.json", import.meta.url), "utf8"));
const qoe = JSON.parse(readFileSync(new URL("../schemas/qoe-event.schema.json", import.meta.url), "utf8"));

const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: "catalog", components: spec.components });

test("home fixture matches the Home schema", () => {
  const validate = ajv.getSchema("catalog#/components/schemas/Home");
  assert.ok(validate(home), JSON.stringify(validate.errors, null, 2));
});

test("title ids are unique across rails", () => {
  const ids = home.rails.flatMap((r) => r.titles.map((t) => t.id));
  assert.equal(new Set(ids).size, ids.length);
});

test("QoE schema accepts a first_frame event and rejects unknown fields", () => {
  const validate = ajv.compile(qoe);
  const ok = { type: "first_frame", sessionId: "abcd1234", titleId: "sintel", platform: "webos", tsMs: 1, startupMs: 840 };
  assert.ok(validate(ok), JSON.stringify(validate.errors));
  assert.equal(validate({ ...ok, extra: 1 }), false);
  assert.equal(validate({ ...ok, platform: "tizen" }), false);
});

// docs/architecture.md §2: engagement model and seek-aware QoE.
const base = { sessionId: "abcd1234", titleId: "sintel", platform: "firetv", tsMs: 1 };
const qoeValidate = () => ajv.compile(qoe);

test("engagement events are valid with their required fields", () => {
  const v = qoeValidate();
  const ok = [
    { ...base, type: "heartbeat", positionSec: 61.5, engagement: "active", lastInputMs: 4000 },
    { ...base, type: "state_change", engagement: "passive", lastInputMs: 5_400_000 },
    { ...base, type: "seek_start", positionSec: 10 },
    { ...base, type: "seek_end", positionSec: 150 },
    { ...base, type: "pause", positionSec: 30 },
    { ...base, type: "resume", positionSec: 30 },
    { ...base, type: "exit_before_start" },
    { ...base, type: "session_end", endReason: "abandoned", positionSec: 900 },
  ];
  for (const e of ok) assert.ok(v(e), `${e.type}: ${JSON.stringify(v.errors)}`);
});

test("heartbeat needs position and engagement; session_end needs a reason", () => {
  const v = qoeValidate();
  assert.equal(v({ ...base, type: "heartbeat", engagement: "active" }), false);
  assert.equal(v({ ...base, type: "heartbeat", positionSec: 1 }), false);
  assert.equal(v({ ...base, type: "state_change" }), false);
  assert.equal(v({ ...base, type: "session_end" }), false);
  assert.equal(v({ ...base, type: "session_end", endReason: "bored" }), false);
  assert.equal(v({ ...base, type: "heartbeat", positionSec: 1, engagement: "asleep" }), false);
});

// Artwork (catalog.yaml Title.artwork): paths are relative to the catalog document, so clients bundle or serve them
// next to it. Budgets keep a TV app package small (Roku packages every image).
const jpegSize = (buf) => {
  for (let i = 2; i < buf.length;) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
};
const artFile = (p) => readFileSync(new URL(`../fixtures/${p}`, import.meta.url));

test("every title has 16:9 JPEG thumbnail and backdrop artwork within budget", () => {
  for (const t of home.rails.flatMap((r) => r.titles)) {
    assert.ok(t.artwork, `${t.id}: no artwork`);
    for (const [kind, width, maxKb] of [["thumbnail", 512, 60], ["backdrop", 1280, 220]]) {
      const buf = artFile(t.artwork[kind]);
      const size = jpegSize(buf);
      assert.ok(size, `${t.id} ${kind}: not a baseline/progressive JPEG`);
      assert.deepEqual(size, { width, height: (width * 9) / 16 }, `${t.id} ${kind}`);
      assert.ok(buf.length <= maxKb * 1024, `${t.id} ${kind}: ${Math.round(buf.length / 1024)} KB > ${maxKb} KB`);
    }
  }
});

test("frame-grab artwork from third-party films carries its credit", () => {
  for (const t of home.rails.flatMap((r) => r.titles).filter((t) => t.synopsis.includes("Blender Foundation"))) {
    assert.match(t.artwork.credit ?? "", /Blender Foundation.*CC BY/, t.id);
  }
});
