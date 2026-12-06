#!/usr/bin/env node
// Validate a rubric pack file against the Pariksha rubric pack rules.
// Usage: node validate_rubric_pack.mjs <pack.json> [more.json ...]
// Exit code 0 when every file passes, 1 otherwise. No dependencies.
import { readFile } from "node:fs/promises";

const problems = (pack) => {
  const out = [];
  if (!pack || typeof pack !== "object" || Array.isArray(pack)) return ["not a JSON object"];
  if (pack.schemaVersion !== 1) out.push("schemaVersion must be 1");
  for (const key of ["id", "title", "source"]) {
    if (typeof pack[key] !== "string" || pack[key].length === 0) out.push(`missing or empty ${key}`);
  }
  if (pack.passingScore !== undefined && (typeof pack.passingScore !== "number" || pack.passingScore < 0 || pack.passingScore > 100)) {
    out.push("passingScore must be a number from 0 to 100");
  }
  if (!Array.isArray(pack.dimensions) || pack.dimensions.length === 0) {
    out.push("dimensions must be a non-empty array");
  } else {
    let total = 0;
    for (const [i, d] of pack.dimensions.entries()) {
      if (!d || typeof d !== "object") { out.push(`dimension ${i} is not an object`); continue; }
      if (typeof d.id !== "string" || !d.id) out.push(`dimension ${i} is missing id`);
      if (typeof d.label !== "string" || !d.label) out.push(`dimension ${i} is missing label`);
      if (typeof d.weight !== "number" || d.weight < 0 || d.weight > 1) out.push(`dimension ${i} has a bad weight`);
      else total += d.weight;
    }
    if (total > 1.001) out.push(`dimension weights add up to ${total}, more than 1`);
  }
  return out;
};

let failed = false;
for (const path of process.argv.slice(2)) {
  let pack;
  try {
    pack = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    console.log(`FAIL ${path}: ${error.message}`);
    failed = true;
    continue;
  }
  const found = problems(pack);
  if (found.length === 0) {
    console.log(`OK   ${path} (${pack.id}: ${pack.title})`);
  } else {
    for (const p of found) console.log(`FAIL ${path}: ${p}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
