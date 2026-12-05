import { strToU8, zipSync } from "fflate";
import { TYPES, computeYear, parseISO } from "./logic.js";

const hours = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const xmlEscape = (value) =>
	String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");

const columnName = (index) => {
	let name = "";
	while (index > 0) {
		index -= 1;
		name = String.fromCharCode(65 + (index % 26)) + name;
		index = Math.floor(index / 26);
	}
	return name;
};

const cellXml = (reference, value) => {
	if (value === null || value === undefined) return `<c r="${reference}"/>`;
	if (typeof value === "number" && Number.isFinite(value)) {
		return `<c r="${reference}"><v>${value}</v></c>`;
	}
	return `<c r="${reference}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
};

function worksheetXml(rows, widths, freezeHeader = true, filterRows = true) {
	const lastColumn = columnName(widths.length);
	const columns = widths
		.map(
			(width, index) =>
				`<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
		)
		.join("");
	const rowXml = rows
		.map((row, rowIndex) => {
			const number = rowIndex + 1;
			const cells = row
				.map((value, columnIndex) =>
					cellXml(`${columnName(columnIndex + 1)}${number}`, value),
				)
				.join("");
			return `<row r="${number}">${cells}</row>`;
		})
		.join("");
	const views = freezeHeader
		? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
		: "";
	const autoFilter = filterRows
		? `<autoFilter ref="A1:${lastColumn}${rows.length}"/>`
		: "";
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${views}<cols>${columns}</cols><sheetData>${rowXml}</sheetData>${autoFilter}</worksheet>`;
}

function createWorkbookSheets(year, data) {
	const calculation = computeYear(year, data);
	const dailyHeaders = [
		"Date",
		"Day",
		"Week",
		"Quarter",
		...TYPES.map((type) => type.label),
		"Worked Hours",
	];
	const dailyRows = [dailyHeaders];

	for (const week of calculation.weeks) {
		for (const date of week.days) {
			const entry = data.entries?.[date] || {};
			const worked = TYPES.filter((type) => type.counts).reduce(
				(total, type) => total + hours(entry[type.key]),
				0,
			);
			dailyRows.push([
				date,
				new Intl.DateTimeFormat("en", {
					weekday: "long",
					timeZone: "UTC",
				}).format(new Date(parseISO(date))),
				week.n,
				`Q${week.q + 1}`,
				...TYPES.map((type) => hours(entry[type.key])),
				worked,
			]);
		}
	}

	const summaryRows = [
		[
			"Quarter",
			"Target Hours",
			"Carried In",
			"Worked Hours",
			"Still Owed",
			"Overtime",
		],
	];
	calculation.quarters.forEach((quarter, index) => {
		summaryRows.push([
			`Q${index + 1}`,
			quarter.target,
			quarter.carry,
			quarter.worked,
			quarter.owed,
			quarter.overtime,
		]);
	});
	summaryRows.push([
		"Year Total",
		calculation.quarters.reduce((total, quarter) => total + quarter.target, 0),
		null,
		calculation.totals.worked,
		null,
		calculation.totals.overtime,
	]);

	const yearTotalRows = [
		["Year Total Hours", "Hours"],
		...TYPES.map((type) => [type.label, calculation.totals[type.key]]),
		["Total Worked Hours", calculation.totals.worked],
		[null, null],
		["Quarter", "Hours Worked"],
		...calculation.quarters.map((quarter, index) => [
			`Q${index + 1}`,
			quarter.worked,
		]),
		["Year Total", calculation.totals.worked],
	];

	const dailyWidths = [14, 14, 9, 10, ...TYPES.map(() => 20), 16];
	return {
		daily: worksheetXml(dailyRows, dailyWidths),
		summary: worksheetXml(summaryRows, [14, 18, 16, 18, 16, 16]),
		yearTotals: worksheetXml(yearTotalRows, [28, 18], false, false),
	};
}

export function createYearWorkbook(year, data) {
	const sheets = createWorkbookSheets(year, data);
	const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${year} Daily" sheetId="1" r:id="rId1"/><sheet name="Quarter Summary" sheetId="2" r:id="rId2"/><sheet name="Year Totals" sheetId="3" r:id="rId3"/></sheets></workbook>`;
	const workbookRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/></Relationships>`;
	const rootRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
	const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
	return zipSync({
		"[Content_Types].xml": strToU8(contentTypes),
		"_rels/.rels": strToU8(rootRelationships),
		"xl/workbook.xml": strToU8(workbookXml),
		"xl/_rels/workbook.xml.rels": strToU8(workbookRelationships),
		"xl/worksheets/sheet1.xml": strToU8(sheets.daily),
		"xl/worksheets/sheet2.xml": strToU8(sheets.summary),
		"xl/worksheets/sheet3.xml": strToU8(sheets.yearTotals),
	});
}

export async function downloadYearExcel(year, data) {
	const bytes = createYearWorkbook(year, data);
	const blob = new Blob([bytes], {
		type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	});
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = `hours-${year}.xlsx`;
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}
