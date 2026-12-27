import { test } from "node:test";
import assert from "node:assert/strict";
import { channelGrowth, isUsableTeardown, outlierScore, subsSince } from "../src/lib/outcomes.ts";

test("refreshing twice does not report the whole channel as new subscribers", () => {
  const snapshot = { subs_at_made: 500_000 };
  assert.equal(subsSince(500_000, snapshot), 0);
  assert.equal(subsSince(500_000, snapshot), 0);
  assert.equal(subsSince(500_900, snapshot), 900);
});

test("unknown growth stays unknown instead of becoming zero", () => {
  assert.equal(subsSince(500_000, {}), null);
  assert.equal(subsSince(null, { subs_at_made: 10 }), null);
  assert.equal(subsSince(100, { subs_at_made: 0 }), 100);
});

test("overlapping videos are not double counted", () => {
  assert.equal(
    channelGrowth([{ subs_gained: 900 }, { subs_gained: 400 }, { subs_gained: null }]),
    900,
  );
  assert.equal(channelGrowth([{ subs_gained: null }]), null);
});

test("outlier score", () => {
  assert.equal(outlierScore(4_700_000, 2_750_000), 1.71);
  assert.equal(outlierScore(10, 0), null);
});

test("a blank teardown is rejected", () => {
  const blank = {
    why_winning: "",
    cadence: "",
    hook_style: "",
    title_patterns: "",
    thumbnail_approach: "",
    typical_length: "",
    content_pillars: ["a", "b", "c"],
  };
  assert.equal(isUsableTeardown(blank), false);
  assert.equal(isUsableTeardown(null), false);
  assert.equal(
    isUsableTeardown({
      ...blank,
      why_winning: "x",
      cadence: "y",
      hook_style: "z",
      title_patterns: "t",
    }),
    true,
  );
});
