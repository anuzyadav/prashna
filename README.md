# Prashna प्रश्न

[![tests](https://github.com/anuzyadav/prashna/actions/workflows/tests.yml/badge.svg)](https://github.com/anuzyadav/prashna/actions/workflows/tests.yml)

A small database engine in one file. Paste a table, write SELECT, and get the answer.

**[Open it in your browser](https://anuzyadav.github.io/prashna/)**

[![Prashna: ask a table questions with SQL](preview.jpg)](https://anuzyadav.github.io/prashna/)

You can also download it and double-click `index.html`. Nothing to install, and it works offline. There is also a [PDF guide](Guide.pdf).

## How to use it

1. Choose an example question, or write your own.
2. Press Run, or Ctrl and Enter together.
3. To use your own data, paste CSV text in the table box. The first line holds the names of the columns.
4. Open Plan to see the steps the engine takes.

## How it works

The logic is in [`engine.js`](engine.js), apart from the page, with no libraries.

- The question is cut into words, then a parser builds a tree from it.
- The engine runs in this order: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. That is why WHERE cannot use COUNT.
- Empty cells are NULL. As in real databases, NULL is never equal to anything, so use IS NULL.
- It supports COUNT, SUM, AVG, MIN, MAX, LIKE, IN, BETWEEN and DISTINCT.

## What it cannot do

- One table only. There is no JOIN.
- It reads data and cannot change it.
- The data stays in this page and is gone when you close it.

## Tests

```
npm test
```

## Credits

Fonts: Glegoo, Hind, IBM Plex Mono, SIL Open Font License 1.1.

Developed by [Anuz Yadav](https://www.instagram.com/anuzz_yadu/). MIT licence.
