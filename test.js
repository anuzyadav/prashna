// Developed by Anuz Yadav, https://www.instagram.com/anuzz_yadu
"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const Query = require("./engine.js");

const people = Query.table('name,town,age\nSita,Kalaiya,20\nRam,Birgunj,30\n"Rai, Maya",Kalaiya,\nO\'Neil,Birgunj,25\nसीता,Pokhara,20');
const ask = (sql) => Query.run(sql, { people }).rows;
test("reads CSV with quotes, numbers and empty cells", () => {
  assert.deepEqual(people.rows[2], { name: "Rai, Maya", town: "Kalaiya", age: null });
  assert.deepEqual(Query.table('a,b\r\n"x ""y"" \nz", 007\r\n').rows, [{ a: 'x "y" \nz', b: 7 }]);
  assert.throws(() => Query.table("a,b\n1"), /Row 1 has 1/); assert.throws(() => Query.table("a,a\n1,2"), /own name/); assert.throws(() => Query.table('a\n"x'), /never closed/);
});
test("filters, sums and sorts", () => {
  assert.deepEqual(ask("select name from people where age >= 25 order by age desc"), [["Ram"], ["O'Neil"]]);
  assert.deepEqual(ask("SELECT age * 2 + 1 a FROM people WHERE name = 'O''Neil'"), [[51]]);
  assert.deepEqual(ask("SELECT name FROM people WHERE town = 'Pokhara' OR town = 'Kalaiya' AND age = 20"), [["Sita"], ["सीता"]]);
  assert.deepEqual(ask("SELECT 2 + 3 * 4, (2 + 3) * 4, 10 - 4 - 3, -2 * 3, 7 / 0 FROM people LIMIT 1"), [[14, 20, 3, -6, null]]);
});
test("groups", () => {
  assert.deepEqual(ask("SELECT town, COUNT(*), COUNT(age), AVG(age) FROM people GROUP BY town HAVING COUNT(*) > 1 ORDER BY 1"), [["Birgunj", 2, 2, 27.5], ["Kalaiya", 2, 1, 20]]);
  assert.deepEqual(ask("SELECT COUNT(DISTINCT age) n, MIN(name), MAX(age), SUM(age) FROM people"), [[3, "O'Neil", 30, 95]]);
  assert.deepEqual(ask("SELECT COUNT(*), SUM(age) FROM people WHERE age > 99"), [[0, null]]);
  assert.deepEqual(ask("SELECT town, COUNT(*) FROM people WHERE age > 99 GROUP BY town"), []);
});
test("unknown values follow SQL", () => {
  assert.equal(ask("SELECT * FROM people WHERE age = NULL").length, 0);
  assert.equal(ask("SELECT * FROM people WHERE age IS NULL").length, 1);
  assert.equal(ask("SELECT * FROM people WHERE NOT age = 20").length, 2);
  assert.equal(ask("SELECT * FROM people WHERE age <> 20 OR age IS NOT NULL").length, 4);
  assert.equal(ask("SELECT * FROM people WHERE age NOT IN (20, NULL)").length, 0);
});
test("LIKE, IN, BETWEEN and functions", () => {
  assert.deepEqual(ask("SELECT name FROM people WHERE name LIKE '%a%a'").flat(), ["Rai, Maya"]);
  assert.equal(ask("SELECT * FROM people WHERE age BETWEEN 20 AND 25 AND town IN ('Birgunj', 'Pokhara')").length, 2);
  assert.deepEqual(ask("SELECT UPPER(name), LENGTH(name), ROUND(age / 3, 2) FROM people LIMIT 1 OFFSET 1"), [["RAM", 3, 10]]);
  for (const [t, p, r] of [["abc", "a%", true], ["abc", "a_c", true], ["abc", "_", false], ["", "%", true], ["a.c", "a.c", true], ["abc", "a.c", false], ["aaab", "%ab", true]]) assert.equal(Query.like(t, p), r);
  const t = performance.now(); assert.equal(Query.like("a".repeat(3000), "%a%a%a%a%a%b"), false); assert.ok(performance.now() - t < 1000);
});
test("short names work later in the question", () => { assert.deepEqual(ask("SELECT town t, COUNT(*) AS n FROM people GROUP BY t HAVING n = 1"), [["Pokhara", 1]]); assert.deepEqual(ask("SELECT DISTINCT town FROM people ORDER BY town DESC LIMIT 1"), [["Pokhara"]]); });
test("mistakes are explained", () => {
  for (const [q, m] of [["SELECT x FROM people", /no column called “x”/], ["SELECT * FROM y", /no table called/], ["SELECT name people", /Expected FROM/], ["SELECT * FROM people WHERE COUNT(*) > 1", /Use HAVING/], ["SELECT * FROM people LIMIT 1 WHERE age", /The order is/], ["SELECT 'a FROM people", /never closed/], ["SELECT name + 1 FROM people", /needs numbers/], ["SELECT hack(1) FROM people", /no function/], ["SELECT constructor(1) FROM people", /no function/], ["DELETE FROM people", /Expected SELECT/], ["", /Expected SELECT/], ["SELECT constructor FROM people WHERE age > 99", /no column/]]) assert.throws(() => ask(q), m, q);
});
