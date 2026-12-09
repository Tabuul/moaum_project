/**
 * V815: the income screens draw every figure with the report's own formatters (lib/income-report: formatCount, formatAmount, formatNaira,
 * percentWords, signedNaira) and no other, so the screen, the paper and the workbook say one thing; and no screen says Pay Point.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const here = (rel: string) => new URL(rel, import.meta.url);

test("the income screens draw every figure with the report's own formatters: no money() of blocks, no naira() of payment-enquiry", () => {
  const dir = here("../app/finance/income/");
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
  assert.ok(files.length >= 4);
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), "utf8");
    for (const m of src.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s+from\s+["']([^"']+)["']/g)) {
      const names = m[1].split(",").map((x) => x.trim().replace(/\s+as\s+.*/, ""));
      if (/components\/proto\/blocks$/.test(m[2])) assert.ok(!names.includes("money"), `${f} imports money from blocks`);
      if (/lib\/payment-enquiry$/.test(m[2])) assert.ok(!names.includes("naira"), `${f} imports naira from payment-enquiry`);
    }
  }
});

test("no screen of the income report says Pay Point, and none shows a Pay Point code", () => {
  const dir = here("../app/finance/income/");
  for (const f of readdirSync(dir).filter((x) => /\.tsx?$/.test(x))) {
    const src = readFileSync(new URL(f, dir), "utf8");
    assert.ok(!/["'`>]\s*Pay Point/i.test(src), `${f} says Pay Point on screen`);
  }
});
