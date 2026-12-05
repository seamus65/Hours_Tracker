# Hours Tracker

A React (Vite) version of the "Hours Record" Excel workbook, built for a phone.

## Run it

```
npm install
npm run dev        # opens on your network so you can try it on a phone
npm test           # checks the calculation rules against the workbook's 2026 and 2027 figures
npm run build      # static site in dist/
```

## Bring your existing hours across

`hours-data.json` contains every entry from the 2026 and 2027 sheets (99 days) plus the manual
opening balances typed into the 2026 sheet (-480, -480, -440). In the app:
**⚙ → Import backup… → hours-data.json**.

To export the selected year as an Excel workbook, choose **⚙ → Export [year] as Excel (.xlsx)**.
The workbook contains three sheets:

- **[year] Daily** — daily entries for each activity, with date, week, quarter, and worked hours.
- **Quarter Summary** — each quarter's target, carried-in hours, hours worked, hours still owed, and overtime.
- **Year Totals** — annual totals by activity, overall worked hours, and hours worked in each quarter.

## What it does (same rules as the workbook)

- Weeks run Sunday–Saturday; week 1 is the week containing 1 January; Q1 = weeks 1–13, Q2 = 14–26,
  Q3 = 27–39, Q4 = 40 to the end. 52- or 53-week years are handled automatically, so there is no
  "create next year" step: use the › arrow.
- Worked hours = Offshore + Onshore + Holiday. Mandatory Holiday, Illness and Not working are recorded only.
- Each quarter: 480 standard hours + hours carried in − hours worked. Left over = still owed (carried to the next
  quarter, and into next year's Q1); short = overtime.
- Today / Q1–Q4 jump buttons, per-week totals, year totals, tap a day to edit, "+ Range" to fill a
  whole swing in one go.

## Notes

- Data is saved in the browser on the device (localStorage). It does not sync between devices: use
  Export / Import to move it. Anyone visiting a hosted copy sees an empty app, never your data.
- To use on a phone: host the `dist/` folder on any static host (Netlify, Vercel, GitHub Pages, Azure Static
  Web Apps), open it in the phone browser and choose "Add to Home Screen". It works offline after the first visit.
- Differences from the workbook: the workbook's Q2 "Standard" cell (K2) points at Q1's overtime cell
  (`=$N$97`); the app shows Q2's real worked hours. Macros and sheet protection are not needed.
