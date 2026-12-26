#!/usr/bin/env node
// Lists what is where in a file, so that only the lines wanted get read. `npm run outline -- <file>...`
// prints each function, class, type and constant of a .ts or .mjs file, the headings of a .md file, the functions of a .py file, or the comments
// and media queries of a .css file, each with its line range.
import { readFileSync } from "node:fs";
import { parseAst } from "rolldown/parseAst";

const print = (from, to, depth, name) => console.log(`${from}-${to}\t${"  ".repeat(depth)}${name.slice(0, 90)}`);

const NAMED = /^(FunctionDeclaration|ClassDeclaration|TSInterfaceDeclaration|TSTypeAliasDeclaration|MethodDefinition)$/;

function code(file, text) {
  const line = (pos) => text.slice(0, pos).split("\n").length;
  const walk = (node, depth) => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth));
    if (!node || typeof node.type !== "string") return;
    let name = NAMED.test(node.type) ? (node.id ?? node.key)?.name : undefined;
    if (node.type === "VariableDeclaration") {
      const { id, init } = node.declarations[0];
      // Inside a function, only what is itself a function or runs long.
      const long = line(node.end) - line(node.start) > 8;
      if (depth === 0 || long || init?.type === "ArrowFunctionExpression") name = text.slice(id.start, id.typeAnnotation?.start ?? id.end).replace(/\s+/g, " ");
    }
    if (name) print(line(node.start), line(node.end), depth, name);
    if (name && depth >= 2) return;
    for (const child of Object.values(node)) if (child && typeof child === "object") walk(child, name ? depth + 1 : depth);
  };
  walk(parseAst(text, { lang: "ts" }), 0);
}

/** Each matching line starts a part that runs to the next one. */
function parts(lines, start) {
  const at = lines.flatMap((l, i) => (start.test(l) ? [i] : []));
  at.forEach((i, n) => print(i + 1, at[n + 1] ?? lines.length, 0, lines[i].trim()));
}

for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  console.log(`== ${file} (${lines.length} lines)`);
  if (file.endsWith(".md")) parts(lines, /^#{1,4} |^- \*\*/);
  else if (file.endsWith(".css")) parts(lines, /^\/\*|^@media/);
  else if (file.endsWith(".py")) parts(lines, /^\s*(def|class) /);
  else code(file, text);
}
