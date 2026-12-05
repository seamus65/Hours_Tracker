import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { buildWeeks, weekCount } from "../src/logic.js";
import { createYearWorkbook } from "../src/excelExport.js";

const cellValue = (xml, reference) => {
	const cell = xml.match(new RegExp(`<c r="${reference}"[^>]*>(.*?)</c>`))?.[1];
	if (!cell) return undefined;
	return cell.match(/<v>(.*?)<\/v>/)?.[1] ?? cell.match(/<t>(.*?)<\/t>/)?.[1];
};

test("selected year export includes daily entries and quarter summaries in a valid workbook", () => {
	const year = 2030;
	const q1Date = buildWeeks(year).find((week) => week.q === 0).days[0];
	const data = {
		entries: { [q1Date]: { off: 12, mand: 8 } },
		overrides: { [year]: { 0: 7 } },
		target: 480,
	};

	const archive = unzipSync(createYearWorkbook(year, data));
	const workbook = strFromU8(archive["xl/workbook.xml"]);
	const daily = strFromU8(archive["xl/worksheets/sheet1.xml"]);
	const summary = strFromU8(archive["xl/worksheets/sheet2.xml"]);
	const yearTotals = strFromU8(archive["xl/worksheets/sheet3.xml"]);

	assert.match(workbook, new RegExp(`name="${year} Daily"`));
	assert.match(workbook, /name="Quarter Summary"/);
	assert.match(workbook, /name="Year Totals"/);
	assert.equal(
		(daily.match(/<row r="\d+">/g) || []).length,
		1 + weekCount(year) * 7,
	);
	assert.equal(cellValue(daily, "D2"), "Q1");
	assert.equal(cellValue(daily, "E2"), "12");
	assert.equal(cellValue(daily, "H2"), "8");
	assert.equal(cellValue(daily, "K2"), "12");
	assert.deepEqual(
		["A2", "B2", "C2", "D2", "E2", "F2"].map((cell) =>
			cellValue(summary, cell),
		),
		["Q1", "480", "7", "12", "475", "0"],
	);
	assert.deepEqual(
		["D2", "D3", "D4", "D5"].map((cell) => cellValue(summary, cell)),
		["12", "0", "0", "0"],
	);
	assert.equal(cellValue(summary, "A6"), "Year Total");
	assert.equal(cellValue(summary, "D6"), "12");
	assert.deepEqual(
		["A2", "B2", "A8", "B8", "A11", "B11", "A14", "B14", "A15", "B15"].map(
			(cell) => cellValue(yearTotals, cell),
		),
		[
			"Offshore",
			"12",
			"Total Worked Hours",
			"12",
			"Q1",
			"12",
			"Q4",
			"0",
			"Year Total",
			"12",
		],
	);
	assert.ok(archive["[Content_Types].xml"]);
	assert.ok(archive["xl/worksheets/sheet3.xml"]);
});
