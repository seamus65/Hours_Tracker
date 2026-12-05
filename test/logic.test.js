import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	computeYear,
	weekCount,
	yearOfDate,
	buildWeeks,
} from "../src/logic.js";

const data = JSON.parse(
	readFileSync(new URL("../hours-data.json", import.meta.url)),
);

test("week counts match the workbook sheets (2028 has 53 weeks)", () => {
	assert.deepEqual(
		[2026, 2027, 2028, 2029, 2030, 2031].map(weekCount),
		[52, 52, 53, 52, 52, 52],
	);
});

test("week 1 dates match the workbook", () => {
	assert.equal(buildWeeks(2026)[0].days[0], "2025-12-28");
	assert.equal(buildWeeks(2027)[0].days[0], "2026-12-27");
	assert.equal(buildWeeks(2030)[0].days[0], "2029-12-30");
	assert.equal(buildWeeks(2031)[0].days[0], "2030-12-29");
});

test("dates map to the right year sheet", () => {
	assert.equal(yearOfDate("2026-12-26"), 2026);
	assert.equal(yearOfDate("2026-12-27"), 2027);
	assert.equal(yearOfDate("2026-12-28"), 2027);
	assert.equal(yearOfDate("2028-12-30"), 2028);
	assert.equal(yearOfDate("2028-12-31"), 2029);
});

test("2026 reproduces the workbook totals", () => {
	const y = computeYear(2026, data);
	const t = y.totals;
	assert.deepEqual(
		[t.off, t.on, t.hol, t.mand, t.ill, t.nw],
		[204, 188, 40, 8, 0, 152],
	);
	assert.deepEqual(
		y.quarters.map((q) => q.worked),
		[0, 0, 40, 392],
	); // Q1..Q4 "Standard" row
	assert.deepEqual(
		y.quarters.map((q) => q.overtime),
		[0, 0, 0, 0],
	);
	assert.deepEqual(
		y.quarters.map((q) => q.carry),
		[-480, -480, -440, 0],
	);
});

test("2027 reproduces the workbook totals and carries 2026 Q4 forward", () => {
	const y = computeYear(2027, data);
	const t = y.totals;
	assert.deepEqual(
		[t.off, t.on, t.hol, t.mand, t.ill, t.nw],
		[348, 0, 24, 24, 0, 0],
	);
	assert.equal(y.quarters[0].worked, 372);
	assert.equal(y.quarters[0].carry, 88); // 480 - 392 owed at the end of 2026 Q4
});

test("Q4 hours owed carry automatically into the following year Q1", () => {
	const weeks = buildWeeks(2030);
	const entries = {};
	for (const q of [0, 1, 2]) {
		entries[weeks.find((week) => week.q === q).days[0]] = { off: 480 };
	}
	entries[weeks.find((week) => week.q === 3).days[0]] = { off: 100 };

	const d = { entries, overrides: {}, target: 480 };
	const previousYear = computeYear(2030, d);
	const newYear = computeYear(2031, d);

	assert.equal(previousYear.quarters[3].owed, 380);
	assert.equal(newYear.quarters[0].carryAuto, 380);
	assert.equal(newYear.quarters[0].carry, 380);
});

test("overtime appears when worked hours exceed target + carry", () => {
	const d = {
		entries: { "2030-02-04": { off: 600 } },
		overrides: {},
		target: 480,
	};
	const y = computeYear(2030, d);
	assert.equal(y.quarters[0].overtime, 120);
	assert.equal(y.quarters[0].owed, 0);
	assert.equal(y.quarters[1].carry, 0);
});
