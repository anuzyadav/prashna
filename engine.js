// Prashna: ask a table questions with SQL
// Developed by Anuz Yadav, https://www.instagram.com/anuzz_yadu
"use strict";

const Query = (() => {
/** Reads CSV with quotes. Numbers become numbers, empty cells become null. */
function table(text) {
  const rows = [[]];
  let cell = "", quoted = false, was = false;
  const end = () => { const t = was ? cell : cell.trim(); rows.at(-1).push(!was && t === "" ? null : !was && /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t); cell = ""; was = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = was = true; cell = ""; }
    else if (c === ",") end();
    else if (c === "\n") { end(); rows.push([]); }
    else if (c !== "\r" && !(was && c === " ")) cell += c;
  }
  if (quoted) throw new Error("A quote mark in the table is never closed.");
  end();
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0] !== null);
  if (!head) throw new Error("The table is empty.");
  const columns = head.map((h) => String(h ?? "").trim().toLowerCase().replace(/\s+/g, "_"));
  if (columns.some((c) => !c) || new Set(columns).size < columns.length) throw new Error("Every column needs its own name in the first line.");
  body.forEach((r, i) => { if (r.length !== columns.length) throw new Error(`Row ${i + 1} has ${r.length} cells, but there are ${columns.length} columns.`); });
  return { columns, rows: body.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]]))) };
}

const KEYS = new Set("select distinct from where group by having order limit offset asc desc as and or not in like between is null".split(" "));
const TOTALS = new Set(["count", "sum", "avg", "min", "max"]);
const PLAIN = { upper: (x) => String(x).toUpperCase(), lower: (x) => String(x).toLowerCase(), length: (x) => [...String(x)].length, round: (x, n = 0) => { const p = 10 ** n; return Math.round((Number(x) + Number.EPSILON) * p) / p; }, abs: (x) => Math.abs(x) };

function tokens(sql) {
  const out = [], find = /\s+|--[^\n]*|(\d+(?:\.\d+)?)|'((?:[^']|'')*)'|"([^"]+)"|([\p{L}_][\p{L}\p{M}\p{N}_]*)|(<>|!=|<=|>=|[-+*/%=<>(),;])/uy;
  while (find.lastIndex < sql.length) {
    const at = find.lastIndex, m = find.exec(sql);
    if (!m) throw new Error(sql[at] === "'" ? "A text is never closed. Put ' at the end." : `“${[...sql.slice(at)][0]}” is not understood.`);
    if (m[1] !== undefined) out.push({ type: "value", value: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ type: "value", value: m[2].replaceAll("''", "'") });
    else if (m[3] !== undefined) out.push({ type: "name", text: m[3].toLowerCase() });
    else if (m[4]) { const t = m[4].toLowerCase(); out.push({ type: KEYS.has(t) ? "key" : "name", text: t }); }
    else if (m[5]) out.push({ type: "sign", text: m[5] === "!=" ? "<>" : m[5] });
  }
  return out.filter((t) => t.text !== ";");
}

function parse(sql) {
  const list = tokens(sql);
  let i = 0;
  const show = (t) => (t ? `“${t.text ?? t.value}”` : "the end");
  const is = (...words) => words.every((w, n) => list[i + n]?.text === w && list[i + n].type !== "name");
  const take = (...words) => is(...words) && Boolean(i += words.length);
  const need = (...words) => { if (!take(...words)) throw new Error(`Expected ${words.join(" ").toUpperCase()} but found ${show(list[i])}.`); };
  const many = (one) => { const out = [one()]; while (take(",")) out.push(one()); return out; };
  const pair = (next, ...signs) => () => { let left = next(); while (list[i]?.type === "sign" && signs.includes(list[i].text)) left = { op: list[i++].text, left, right: next() }; return left; };

  function single() {
    const t = list[i++];
    if (t?.type === "value") return { op: "value", value: t.value };
    if (t?.text === "null" && t.type === "key") return { op: "value", value: null };
    if (t?.text === "-") return { op: "minus", left: single() };
    if (t?.text === "(") { const e = or(); need(")"); return e; }
    if (t?.type !== "name") throw new Error(`Something is missing before ${show(t)}.`);
    if (!take("(")) return { op: "column", name: t.text };
    if (TOTALS.has(t.text)) {
      if (t.text === "count" && take("*")) { need(")"); return { op: "total", name: "count", of: null }; }
      const distinct = take("distinct"), of = or(); need(")");
      return { op: "total", name: t.text, distinct, of };
    }
    if (!Object.hasOwn(PLAIN, t.text)) throw new Error(`There is no function called ${t.text.toUpperCase()}.`);
    const args = many(or); need(")");
    return { op: "call", name: t.text, args };
  }
  const times = pair(single, "*", "/", "%"), plus = pair(times, "+", "-");
  function compare() {
    const left = plus();
    if (take("is", "not", "null")) return { op: "not", left: { op: "empty", left } };
    if (take("is", "null")) return { op: "empty", left };
    const not = take("not"), wrap = (e) => (not ? { op: "not", left: e } : e);
    if (take("in")) { need("("); const options = many(plus); need(")"); return wrap({ op: "in", left, options }); }
    if (take("like")) return wrap({ op: "like", left, right: plus() });
    if (take("between")) { const low = plus(); need("and"); const high = plus(); return wrap({ op: "and", left: { op: ">=", left, right: low }, right: { op: "<=", left, right: high } }); }
    if (not) throw new Error("After NOT write IN, LIKE or BETWEEN.");
    if (list[i]?.type === "sign" && ["=", "<>", "<", ">", "<=", ">="].includes(list[i].text)) return { op: list[i++].text, left, right: plus() };
    return left;
  }
  const no = () => (take("not") ? { op: "not", left: no() } : compare());
  const and = () => { let left = no(); while (take("and")) left = { op: "and", left, right: no() }; return left; };
  function or() { let left = and(); while (take("or")) left = { op: "or", left, right: and() }; return left; }

  need("select");
  const q = { distinct: take("distinct") };
  q.columns = many(() => {
    if (take("*")) return { all: true };
    const from = i, value = or(), text = list.slice(from, i).map((t) => t.text ?? t.value).join(" ").replace(/ ?([(),]) ?/g, "$1").replace(/,/g, ", ");
    let name = text;
    if (take("as") || list[i]?.type === "name") { if (list[i]?.type !== "name") throw new Error("Write a name after AS."); name = list[i++].text; }
    return { value, name };
  });
  need("from");
  if (list[i]?.type !== "name") throw new Error("Write the name of the table after FROM.");
  q.from = list[i++].text;
  if (take("where")) q.where = or();
  if (take("group", "by")) q.group = many(or);
  if (take("having")) q.having = or();
  if (take("order", "by")) q.order = many(() => { const value = or(); return { value, down: take("desc") || (take("asc"), false) }; });
  const number = () => { const t = list[i++]; if (t?.type !== "value" || !Number.isInteger(t.value)) throw new Error("Write a whole number after LIMIT."); return t.value; };
  if (take("limit")) q.limit = number();
  if (take("offset")) q.offset = number();
  if (i < list.length) throw new Error(`${show(list[i])} is not expected here. The order is SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT.`);
  return q;
}

const hasTotal = (e) => Boolean(e) && (e.op === "total" || hasTotal(e.left) || hasTotal(e.right) || (e.args ?? e.options ?? []).some(hasTotal));
// Numbers come before text, as in SQLite.
const rank = (a, b) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : typeof a === "number" ? -1 : 1);

/** Works out a value. Unknown (null) spreads, as in SQL. */
function value(e, row, group) {
  const v = (x) => value(x, row, group);
  switch (e.op) {
    case "value": return e.value;
    case "column": if (!row) return null; if (!Object.hasOwn(row, e.name)) throw new Error(`There is no column called “${e.name}”.`); return row[e.name];
    case "total": {
      if (!group) throw new Error(`${e.name.toUpperCase()} cannot be used in WHERE. Use HAVING.`);
      if (!e.of) return group.length;
      let all = group.map((r) => value(e.of, r)).filter((x) => x !== null);
      if (e.distinct) all = [...new Set(all)];
      if (e.name === "count") return all.length;
      if (!all.length) return null;
      if (e.name === "min" || e.name === "max") return all.reduce((a, b) => ((rank(a, b) < 0) === (e.name === "min") ? a : b));
      if (all.some((x) => typeof x !== "number")) throw new Error(`${e.name.toUpperCase()} needs numbers.`);
      const sum = all.reduce((a, b) => a + b, 0);
      return e.name === "sum" ? sum : sum / all.length;
    }
    case "call": { const args = e.args.map(v); return args.includes(null) ? null : PLAIN[e.name](...args); }
    case "minus": { const x = v(e.left); return x === null ? null : -x; }
    case "empty": return v(e.left) === null;
    case "not": { const x = v(e.left); return x === null ? null : !x; }
    case "and": { const a = v(e.left); if (a !== null && !a) return false; const b = v(e.right); return b !== null && !b ? false : a === null || b === null ? null : true; }
    case "or": { const a = v(e.left); if (a) return true; const b = v(e.right); return b ? true : a === null || b === null ? null : false; }
    case "in": { const a = v(e.left); if (a === null) return null; const all = e.options.map(v); return all.includes(a) ? true : all.includes(null) ? null : false; }
    case "like": { const a = v(e.left), b = v(e.right); return a === null || b === null ? null : like(String(a).toLowerCase(), String(b).toLowerCase()); }
  }
  const a = v(e.left), b = v(e.right);
  if (a === null || b === null) return null;
  switch (e.op) {
    case "=": return a === b;
    case "<>": return a !== b;
    case "<": return rank(a, b) < 0;
    case ">": return rank(a, b) > 0;
    case "<=": return rank(a, b) <= 0;
    case ">=": return rank(a, b) >= 0;
  }
  if (typeof a !== "number" || typeof b !== "number") throw new Error(`“${e.op}” needs numbers.`);
  if ((e.op === "/" || e.op === "%") && b === 0) return null;
  return e.op === "+" ? a + b : e.op === "-" ? a - b : e.op === "*" ? a * b : e.op === "/" ? a / b : a % b;
}

/** % is any text, _ is one letter. Written without a regular expression, so no pattern can make it slow. */
function like(text, pattern) {
  const t = [...text], p = [...pattern];
  let i = 0, j = 0, star = -1, mark = 0;
  while (i < t.length) {
    if (p[j] === "%") { star = j++; mark = i; }
    else if (j < p.length && (p[j] === "_" || p[j] === t[i])) { i++; j++; }
    else if (star >= 0) { j = star + 1; i = ++mark; }
    else return false;
  }
  while (p[j] === "%") j++;
  return j === p.length;
}

function run(sql, tables) {
  const q = parse(sql), source = Object.hasOwn(tables, q.from) ? tables[q.from] : null, plan = [];
  if (!source) throw new Error(`There is no table called “${q.from}”.`);
  let rows = source.rows;
  plan.push(`FROM: read ${rows.length} rows of ${q.from}`);
  if (q.where) { rows = rows.filter((r) => value(q.where, r)); plan.push(`WHERE: ${rows.length} rows fit`); }
  // A short name from SELECT may be used in GROUP BY, HAVING and ORDER BY.
  const names = new Map(q.columns.filter((c) => c.name).map((c) => [c.name, c.value]));
  const known = (e) => !e ? e : e.op === "column" && names.has(e.name) && !source.columns.includes(e.name) ? names.get(e.name) : { ...e, left: known(e.left), right: known(e.right), args: e.args?.map(known), options: e.options?.map(known) };
  const place = (e) => { if (e.op !== "value" || !Number.isInteger(e.value)) return known(e); const c = q.columns[e.value - 1]; if (!c?.value) throw new Error(`There is no column number ${e.value}.`); return c.value; };
  let sets;
  if (q.group || q.having || q.columns.some((c) => hasTotal(c.value))) {
    if (q.columns.some((c) => c.all)) throw new Error("SELECT * does not work together with groups.");
    const by = new Map(), keys = (q.group ?? []).map(place);
    for (const r of rows) { const k = JSON.stringify(keys.map((g) => value(g, r))); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    if (!q.group && !by.size) by.set("", []);
    sets = [...by.values()].map((g) => ({ row: g[0], group: g }));
    if (q.group) plan.push(`GROUP BY: made ${sets.length} groups`);
    if (q.having) { const having = known(q.having); sets = sets.filter((s) => value(having, s.row, s.group)); plan.push(`HAVING: ${sets.length} groups fit`); }
  } else sets = rows.map((row) => ({ row }));
  const columns = q.columns.flatMap((c) => (c.all ? source.columns.map((n) => ({ name: n, value: { op: "column", name: n } })) : [c]));
  // Check names even when no row is left.
  for (const c of columns) if (c.value.op === "column" && !source.columns.includes(c.value.name)) throw new Error(`There is no column called “${c.value.name}”.`);
  let out = sets.map((s) => ({ ...s, cells: columns.map((c) => value(c.value, s.row, s.group)) }));
  plan.push(`SELECT: work out ${columns.length} ${columns.length === 1 ? "column" : "columns"}`);
  if (q.distinct) { const seen = new Set(); out = out.filter((o) => { const k = JSON.stringify(o.cells); return !seen.has(k) && seen.add(k); }); plan.push(`DISTINCT: ${out.length} different rows`); }
  if (q.order) {
    const by = q.order.map((o) => ({ ...o, value: place(o.value) }));
    for (const o of out) o.keys = by.map((b) => value(b.value, o.row, o.group));
    out.sort((a, b) => { for (let i = 0; i < by.length; i++) { const x = a.keys[i], y = b.keys[i], d = x === y ? 0 : x === null ? -1 : y === null ? 1 : rank(x, y); if (d) return by[i].down ? -d : d; } return 0; });
    plan.push(`ORDER BY: sort ${out.length} rows`);
  }
  if (q.limit !== undefined || q.offset) { out = out.slice(q.offset ?? 0, (q.offset ?? 0) + (q.limit ?? Infinity)); plan.push(`LIMIT: keep ${out.length}`); }
  return { columns: columns.map((c) => c.name), rows: out.map((o) => o.cells), plan };
}
return { table, parse, run, like };
})();

if (typeof module === "object") module.exports = Query;
