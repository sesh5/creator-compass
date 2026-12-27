import assert from "node:assert/strict";
import { test } from "node:test";
import { dayLabel, formatTimes, parseSubs, toCsv } from "../src/lib/format.ts";

test("subscriber counts are read the way people write them", () => {
  assert.equal(parseSubs("1,200"), 1200);
  assert.equal(parseSubs("1.2K"), 1200);
  assert.equal(parseSubs("3m"), 3_000_000);
  assert.equal(parseSubs(""), 0);
  assert.equal(parseSubs("about ten"), 0);
});

test("multiples stay readable at any size", () => {
  assert.equal(formatTimes(1.714), "1.71×");
  assert.equal(formatTimes(48.48), "48.5×");
  assert.equal(formatTimes(4375), "4,375×");
  assert.equal(formatTimes(null), "–");
});

test("a title that looks like a formula cannot run in a spreadsheet", () => {
  assert.doesNotMatch(toCsv([["=1+1"]]), /^"?=/);
});

test("history days are named the way people say them", () => {
  const now = new Date(2026, 11, 27, 0, 30);
  assert.equal(dayLabel(new Date(2026, 11, 27, 0, 5).toISOString(), now), "Today");
  assert.equal(dayLabel(new Date(2026, 11, 26, 23, 50).toISOString(), now), "Yesterday");
  assert.equal(dayLabel(new Date(2026, 11, 21, 12).toISOString(), now), "Monday 21 December");
});
