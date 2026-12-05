import { useEffect, useMemo, useRef, useState } from "react";
import {
	TYPES,
	MONTH_SHORT,
	DAY_SHORT,
	DAY,
	QUARTER_FIRST_WEEK,
	computeYear,
	yearOfDate,
	todayISO,
	parseISO,
	toISO,
	fmt,
} from "./logic.js";
import {
	loadData,
	saveData,
	downloadJSON,
	parseImport,
	emptyData,
} from "./storage.js";

const dayLabel = (iso) => {
	const d = new Date(parseISO(iso));
	return `${DAY_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const shortDM = (iso) => {
	const d = new Date(parseISO(iso));
	return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
};

export default function App() {
	const [data, setData] = useState(loadData);
	const [year, setYear] = useState(() => yearOfDate(todayISO()));
	const [editing, setEditing] = useState(null); // ISO date being edited
	const [panel, setPanel] = useState(null); // 'bulk' | 'settings'
	const today = todayISO();
	const pendingScroll = useRef(null);

	useEffect(() => saveData(data), [data]);

	const calc = useMemo(() => computeYear(year, data), [year, data]);

	// scroll after the year has rendered
	useEffect(() => {
		if (pendingScroll.current) {
			const id = pendingScroll.current;
			pendingScroll.current = null;
			document
				.getElementById(id)
				?.scrollIntoView({ behavior: "smooth", block: "start" });
		}
	}, [year, calc]);

	const jumpToWeek = (n) => {
		const id = `week-${year}-${n}`;
		document
			.getElementById(id)
			?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	const goToday = () => {
		const y = yearOfDate(today);
		const week = computeYear(y, data).weeks.find((w) => w.days.includes(today));
		if (y !== year) {
			pendingScroll.current = `week-${y}-${week.n}`;
			setYear(y);
		} else jumpToWeek(week.n);
	};

	const setEntry = (iso, values) => {
		setData((d) => {
			const entries = { ...d.entries };
			const clean = {};
			for (const t of TYPES)
				if (values[t.key] > 0) clean[t.key] = values[t.key];
			if (Object.keys(clean).length) entries[iso] = clean;
			else delete entries[iso];
			return { ...d, entries };
		});
	};

	const setOverride = (q, value) => {
		setData((d) => {
			const overrides = {
				...d.overrides,
				[year]: { ...(d.overrides[year] || {}) },
			};
			if (value === "" || Number.isNaN(Number(value)))
				delete overrides[year][q];
			else overrides[year][q] = Number(value);
			if (!Object.keys(overrides[year]).length) delete overrides[year];
			return { ...d, overrides };
		});
	};

	const bulkApply = ({ type, hours, from, to, weekdaysOnly }) => {
		setData((d) => {
			const entries = { ...d.entries };
			for (let ms = parseISO(from); ms <= parseISO(to); ms += DAY) {
				const dow = new Date(ms).getUTCDay();
				if (weekdaysOnly && (dow === 0 || dow === 6)) continue;
				const iso = toISO(ms);
				const e = { ...(entries[iso] || {}) };
				if (hours > 0) e[type] = hours;
				else delete e[type];
				if (Object.keys(e).length) entries[iso] = e;
				else delete entries[iso];
			}
			return { ...d, entries };
		});
	};

	const currentQ = calc.weeks.find((w) => w.days.includes(today))?.q;

	return (
		<div className='app'>
			<header className='topbar'>
				<div className='row'>
					<button
						className='icon'
						aria-label='Previous year'
						onClick={() => setYear(year - 1)}>
						‹
					</button>
					<h1>{year}</h1>
					<button
						className='icon'
						aria-label='Next year'
						onClick={() => setYear(year + 1)}>
						›
					</button>
					<span className='spacer' />
					<button className='chip' onClick={() => setPanel("bulk")}>
						+ Range
					</button>
					<button className='chip' onClick={() => setPanel("settings")}>
						⚙
					</button>
				</div>
				<div className='row jumps'>
					<button className='chip accent' onClick={goToday}>
						Today
					</button>
					{QUARTER_FIRST_WEEK.map((w, i) => (
						<button key={i} className='chip' onClick={() => jumpToWeek(w)}>
							Q{i + 1}
						</button>
					))}
				</div>
			</header>

			<main>
				<section className='card'>
					<h2>{year} totals</h2>
					<div className='tiles'>
						{TYPES.map((t) => (
							<div
								key={t.key}
								className='tile'
								style={{ borderTopColor: t.color }}>
								<span className='tile-value'>{fmt(calc.totals[t.key])}</span>
								<span className='tile-label'>{t.label}</span>
							</div>
						))}
					</div>
				</section>

				<section className='card'>
					<h2>
						Quarters <small>target {fmt(data.target)} h each</small>
					</h2>
					<div className='qtable'>
						<div className='qrow qhead'>
							<span />
							<span>Worked</span>
							<span>Carried in</span>
							<span>Still owed</span>
							<span>Overtime</span>
						</div>
						{calc.quarters.map((q, i) => {
							const pct = Math.min(
								100,
								Math.round((q.worked / Math.max(q.target + q.carry, 1)) * 100),
							);
							return (
								<div
									key={i}
									className={"qblock" + (i === currentQ ? " current" : "")}>
									<div className='qrow'>
										<strong>Q{i + 1}</strong>
										<span>{fmt(q.worked)}</span>
										<input
											className='carry'
											inputMode='decimal'
											value={q.hasOverride ? data.overrides[year][i] : ""}
											placeholder={fmt(q.carryAuto)}
											onChange={(e) => setOverride(i, e.target.value)}
											aria-label={`Q${i + 1} hours carried in (leave blank for automatic)`}
										/>
										<span className={q.owed > 0 ? "owed" : ""}>
											{fmt(q.owed)}
										</span>
										<span className={q.overtime > 0 ? "ot" : ""}>
											{fmt(q.overtime)}
										</span>
									</div>
									<div className='bar'>
										<div style={{ width: pct + "%" }} />
									</div>
								</div>
							);
						})}
					</div>
					<p className='hint'>
						Worked = Offshore + Onshore + Holiday. “Carried in” is automatic
						(unfinished hours from the previous quarter); type a number to
						override it.
					</p>
				</section>

				{calc.weeks.map((w) => (
					<WeekCard
						key={w.n}
						week={w}
						entries={data.entries}
						today={today}
						onPick={setEditing}
					/>
				))}
			</main>

			{editing && (
				<DayEditor
					date={editing}
					entry={data.entries[editing]}
					onClose={() => setEditing(null)}
					onSave={(vals) => {
						setEntry(editing, vals);
						setEditing(null);
					}}
				/>
			)}
			{panel === "bulk" && (
				<BulkPanel
					today={today}
					onClose={() => setPanel(null)}
					onApply={(p) => {
						bulkApply(p);
						setPanel(null);
					}}
				/>
			)}
			{panel === "settings" && (
				<SettingsPanel
					data={data}
					year={year}
					setData={setData}
					onClose={() => setPanel(null)}
				/>
			)}
		</div>
	);
}

function WeekCard({ week, entries, today, onPick }) {
	const current = today >= week.days[0] && today <= week.days[6];
	const t = week.totals;
	return (
		<section
			className={"week" + (current ? " current" : "")}
			id={`week-${week.year}-${week.n}`}>
			<header>
				<strong>Week {week.n}</strong>
				<span>
					{shortDM(week.days[0])} – {shortDM(week.days[6])} · Q{week.q + 1}
				</span>
			</header>
			<div className='days'>
				{week.days.map((d, i) => {
					const e = entries[d] || {};
					const dom = new Date(parseISO(d)).getUTCDate();
					return (
						<button
							key={d}
							className={"day" + (d === today ? " today" : "")}
							onClick={() => onPick(d)}>
							<span className='dow'>{DAY_SHORT[i]}</span>
							<span className='dnum'>
								{dom === 1 || i === 0 ? shortDM(d) : dom}
							</span>
							{TYPES.filter((x) => e[x.key] > 0).map((x) => (
								<span
									key={x.key}
									className='pill'
									style={{ background: x.color }}>
									{fmt(e[x.key])}
								</span>
							))}
						</button>
					);
				})}
			</div>
			<footer>
				<span>Offshore {fmt(t.off)}</span>
				<span>Onshore {fmt(t.on)}</span>
				<span>Holiday {fmt(t.hol)}</span>
				<b>Total {fmt(t.worked)}</b>
			</footer>
		</section>
	);
}

function Modal({ title, onClose, children }) {
	return (
		<div className='overlay' onClick={onClose}>
			<div
				className='sheet'
				onClick={(e) => e.stopPropagation()}
				role='dialog'
				aria-label={title}>
				<div className='row'>
					<h3>{title}</h3>
					<span className='spacer' />
					<button className='icon' onClick={onClose} aria-label='Close'>
						✕
					</button>
				</div>
				{children}
			</div>
		</div>
	);
}

function DayEditor({ date, entry, onSave, onClose }) {
	const [draft, setDraft] = useState(() =>
		Object.fromEntries(
			TYPES.map((t) => [t.key, entry?.[t.key] ? String(entry[t.key]) : ""]),
		),
	);
	const nums = Object.fromEntries(
		TYPES.map((t) => [t.key, Math.max(0, parseFloat(draft[t.key]) || 0)]),
	);
	const total = TYPES.reduce((s, t) => s + nums[t.key], 0);
	return (
		<Modal title={dayLabel(date)} onClose={onClose}>
			{TYPES.map((t) => (
				<label key={t.key} className='field'>
					<span>
						<i className='dot' style={{ background: t.color }} />
						{t.label}
					</span>
					<input
						inputMode='decimal'
						value={draft[t.key]}
						placeholder='0'
						onChange={(e) => setDraft({ ...draft, [t.key]: e.target.value })}
					/>
					<button
						type='button'
						className='chip'
						onClick={() => setDraft({ ...draft, [t.key]: String(t.quick) })}>
						{t.quick}h
					</button>
				</label>
			))}
			<p className={"hint" + (total > 24 ? " warn" : "")}>
				Day total {fmt(total)} h{total > 24 ? " – more than 24 hours?" : ""}
			</p>
			<div className='row'>
				<button
					className='btn ghost'
					onClick={() =>
						setDraft(Object.fromEntries(TYPES.map((t) => [t.key, ""])))
					}>
					Clear day
				</button>
				<span className='spacer' />
				<button className='btn' onClick={() => onSave(nums)}>
					Save
				</button>
			</div>
		</Modal>
	);
}

function BulkPanel({ today, onApply, onClose }) {
	const [type, setType] = useState("off");
	const [hours, setHours] = useState("12");
	const [from, setFrom] = useState(today);
	const [to, setTo] = useState(today);
	const [weekdaysOnly, setWeekdaysOnly] = useState(false);
	const days = Math.floor((parseISO(to) - parseISO(from)) / DAY) + 1;
	const valid = from && to && days >= 1 && days <= 366;
	return (
		<Modal title='Add hours for a date range' onClose={onClose}>
			<p className='hint'>
				Sets the chosen hours on every day in the range, e.g. a 14-day offshore
				swing. Enter 0 hours to remove that type from the range.
			</p>
			<label className='field'>
				<span>Type</span>
				<select
					value={type}
					onChange={(e) => {
						setType(e.target.value);
						setHours(String(TYPES.find((t) => t.key === e.target.value).quick));
					}}>
					{TYPES.map((t) => (
						<option key={t.key} value={t.key}>
							{t.label}
						</option>
					))}
				</select>
			</label>
			<label className='field'>
				<span>Hours per day</span>
				<input
					inputMode='decimal'
					value={hours}
					onChange={(e) => setHours(e.target.value)}
				/>
			</label>
			<label className='field'>
				<span>From</span>
				<input
					type='date'
					value={from}
					onChange={(e) => setFrom(e.target.value)}
				/>
			</label>
			<label className='field'>
				<span>To</span>
				<input type='date' value={to} onChange={(e) => setTo(e.target.value)} />
			</label>
			<label className='check'>
				<input
					type='checkbox'
					checked={weekdaysOnly}
					onChange={(e) => setWeekdaysOnly(e.target.checked)}
				/>{" "}
				Weekdays only (skip Sat/Sun)
			</label>
			<p className='hint'>
				{valid
					? `${days} day${days === 1 ? "" : "s"} selected`
					: "Pick a valid range (up to 366 days)."}
			</p>
			<div className='row'>
				<span className='spacer' />
				<button
					className='btn'
					disabled={!valid}
					onClick={() =>
						onApply({
							type,
							hours: Math.max(0, parseFloat(hours) || 0),
							from,
							to,
							weekdaysOnly,
						})
					}>
					Apply
				</button>
			</div>
		</Modal>
	);
}

function SettingsPanel({ data, year, setData, onClose }) {
	const [msg, setMsg] = useState("");
	const fileRef = useRef(null);
	const onExportYear = async () => {
		try {
			const { downloadYearExcel } = await import("./excelExport.js");
			await downloadYearExcel(year, data);
			setMsg(`Exported ${year} as an Excel workbook.`);
		} catch (err) {
			setMsg(err.message || "Could not create the Excel workbook.");
		}
	};
	const onFile = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		try {
			const incoming = parseImport(await file.text());
			if (
				window.confirm(
					`Replace the data on this device with ${Object.keys(incoming.entries).length} days from "${file.name}"?`,
				)
			) {
				setData(incoming);
				setMsg("Imported.");
			}
		} catch (err) {
			setMsg(err.message || "Could not read that file.");
		}
		e.target.value = "";
	};
	return (
		<Modal title='Settings & backup' onClose={onClose}>
			<label className='field'>
				<span>Standard hours per quarter</span>
				<input
					inputMode='decimal'
					value={data.target}
					onChange={(e) =>
						setData({ ...data, target: Number(e.target.value) || 0 })
					}
				/>
			</label>
			<p className='hint'>
				Data is stored only on this device. Export a backup regularly, and use
				it to move your hours to another phone or computer.
			</p>
			<div className='stack'>
				<button className='btn' onClick={onExportYear}>
					Export {year} as Excel (.xlsx)
				</button>
				<button className='btn' onClick={() => downloadJSON(data)}>
					Export backup (hours-data.json)
				</button>
				<button className='btn ghost' onClick={() => fileRef.current?.click()}>
					Import backup…
				</button>
				<input
					ref={fileRef}
					type='file'
					accept='application/json,.json'
					hidden
					onChange={onFile}
				/>
				<button
					className='btn danger'
					onClick={() => {
						if (
							window.confirm(
								"Delete ALL hours stored on this device? Export a backup first.",
							)
						) {
							setData(emptyData());
							setMsg("All data cleared.");
						}
					}}>
					Delete all data
				</button>
			</div>
			{msg && <p className='hint'>{msg}</p>}
		</Modal>
	);
}
