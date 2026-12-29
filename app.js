// Developed by Anuz Yadav, https://www.instagram.com/anuzz_yadu
"use strict";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const EXAMPLES = {
  "Average marks in each town": "SELECT town, COUNT(*) AS students, ROUND(AVG(marks), 1) AS average\nFROM students\nWHERE marks IS NOT NULL\nGROUP BY town\nHAVING COUNT(*) > 1\nORDER BY average DESC",
  "The best three": "SELECT name, course, marks\nFROM students\nORDER BY marks DESC\nLIMIT 3",
  "Who has not paid everything": "SELECT name, fee - paid AS still_to_pay\nFROM students\nWHERE paid < fee\nORDER BY still_to_pay DESC",
  "Names that start with S": "SELECT name, town FROM students WHERE name LIKE 's%'",
  "Who missed the exam": "SELECT name, course FROM students WHERE marks IS NULL",
  "All towns": "SELECT DISTINCT town FROM students ORDER BY town",
};
$("csv").value = `name,town,course,marks,fee,paid
Sita,Kalaiya,Excel,88,2500,2500
Ram,Birgunj,Python,72,6000,4000
Asmita,Kalaiya,Python,94,6000,6000
Bikash,Simara,Typing,65,1500,1500
Pooja,Birgunj,Excel,81,2500,1000
Sanjay,Kalaiya,Typing,,1500,0
Nisha,Birgunj,Python,90,6000,6000
Deepak,Simara,Excel,58,2500,2000
Sabina,Kalaiya,Excel,77,2500,2500
Rohit,Hetauda,Python,69,6000,3000`;
function run() {
  try {
    const r = Query.run($("sql").value, { students: Query.table($("csv").value) });
    $("problem").textContent = "";
    $("sum").textContent = `${r.rows.length} ${r.rows.length === 1 ? "row" : "rows"}`;
    const cell = (v) => el("td", { textContent: v === null ? "null" : typeof v === "number" ? v.toLocaleString("en", { maximumFractionDigits: 4 }) : String(v), className: v === null ? "null" : typeof v === "number" ? "n" : "" });
    $("answer").replaceChildren(el("table", {}, el("tr", {}, ...r.columns.map((c, i) => el("th", { textContent: c, className: typeof r.rows[0]?.[i] === "number" ? "n" : "" }))), ...r.rows.slice(0, 500).map((row) => el("tr", {}, ...row.map(cell)))));
    $("plan").replaceChildren(...r.plan.map((t) => el("li", { textContent: t })));
  } catch (error) { $("problem").textContent = error.message; }
}
$("example").append(...Object.keys(EXAMPLES).map((k) => new Option(k)));
$("example").addEventListener("change", () => { $("sql").value = EXAMPLES[$("example").value]; run(); });
$("go").addEventListener("click", run);
$("csv").addEventListener("change", run);
$("sql").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
$("sql").value = Object.values(EXAMPLES)[0];
run();
