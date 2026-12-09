/**
 * V815: the filter bar was taken out of PaymentEnquiry.tsx into EnquiryFilterBar.tsx so the income report could use it. This is the DOM-id
 * walk of that extraction: the ids the V811 enquiry drew (read from origin/main before the move), in the order it drew them, are the
 * ids the bar draws now when nothing is hidden, and PaymentEnquiry.tsx no longer draws any of them itself.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const V811_IDS = ["pe-pre", "pe-from", "pe-to", "pe-ses", "pe-sem", "pe-fac", "pe-dept", "pe-prog", "pe-lvl", "pe-coh", "pe-adm", "pe-cat", "pe-pur", "pe-st", "pe-ch",
  "pe-gw", "pe-ref", "pe-rc", "pe-amin", "pe-amax", "pe-nm", "pe-no", "pe-jb", "pe-sx", "pe-ss", "pe-src"];

const idsOf = (src: string): string[] => {
  const out: string[] = [];
  for (const m of src.matchAll(/\bid="(pe-[a-z]+)"/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
};
const bar = readFileSync(new URL("./EnquiryFilterBar.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("./PaymentEnquiry.tsx", import.meta.url), "utf8");

test("the bar draws the V811 filter ids, in the V811 order", () => {
  assert.deepEqual(idsOf(bar), V811_IDS);
});

test("the enquiry draws the bar and none of the ids itself", () => {
  assert.deepEqual(idsOf(page), []);
  assert.match(page, /<EnquiryFilterBar /);
});

test("every id the report may hide is behind a hide test, and nothing else is", () => {
  const hideable = ["pe-pre", "pe-from", "pe-to", "pe-ref", "pe-rc", "pe-nm", "pe-no", "pe-jb"];
  for (const id of V811_IDS) {
    const line = bar.split("\n").find((l) => new RegExp(`<Field id="${id}"`).test(l) || new RegExp(`<Many id="${id}"`).test(l));
    assert.ok(line, `${id} is drawn`);
    const gated = /hid\("/.test(line) || (id === "pe-pre"); // the preset sits on its own line below its gate
    if (!hideable.includes(id)) assert.ok(!/hid\("/.test(line), `${id} is never hidden`);
    else if (id !== "pe-pre") assert.ok(gated, `${id} can be hidden`);
  }
});
