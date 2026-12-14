/**
 * A JSON Schema 2020-12 checker for public/schema/label-document.v1.json, and
 * only that: it implements the keywords that schema uses and throws on any
 * other, so the schema cannot quietly depend on a rule nothing enforces. Used
 * by the schema's tests (labelSchema.test.ts) and the command-line tool's
 * validate (cli/). No validator dependency for one file.
 */

export type Schema = Record<string, unknown>;

const ANNOTATIONS = new Set(["$schema", "$id", "title", "description", "examples", "$defs"]);

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

function resolve(root: Schema, ref: string): Schema {
  const match = /^#\/\$defs\/([\w-]+)$/.exec(ref);
  const target = match ? (root.$defs as Record<string, Schema>)[match[1]!] : undefined;
  if (!target) throw new Error(`unresolvable $ref ${ref}`);
  return target;
}

/**
 * The problems with `value` under `node` (a part of `root`, or `root` itself),
 * as "path: problem" strings; none means valid. Throws on a keyword it does
 * not implement.
 */
export function checkSchema(root: Schema, node: Schema, value: unknown, path = "$"): string[] {
  const check = (sub: Schema, v: unknown, p: string) => checkSchema(root, sub, v, p);
  const problems: string[] = [];
  for (const [key, rule] of Object.entries(node)) {
    if (ANNOTATIONS.has(key) || key === "then" || key === "else") continue;
    switch (key) {
      case "$ref":
        problems.push(...check(resolve(root, rule as string), value, path));
        break;
      case "type": {
        const actual = typeOf(value);
        if (actual !== rule && !(rule === "number" && actual === "integer")) {
          problems.push(`${path}: expected ${String(rule)}, got ${actual}`);
        }
        break;
      }
      case "const":
        if (value !== rule) problems.push(`${path}: expected ${JSON.stringify(rule)}`);
        break;
      case "enum":
        if (!(rule as unknown[]).includes(value)) {
          problems.push(`${path}: ${JSON.stringify(value)} is not one of the allowed values`);
        }
        break;
      case "minimum":
        if (typeof value === "number" && value < (rule as number)) {
          problems.push(`${path}: below ${String(rule)}`);
        }
        break;
      case "maximum":
        if (typeof value === "number" && value > (rule as number)) {
          problems.push(`${path}: above ${String(rule)}`);
        }
        break;
      case "exclusiveMinimum":
        if (typeof value === "number" && value <= (rule as number)) {
          problems.push(`${path}: not above ${String(rule)}`);
        }
        break;
      // JSON Schema counts code points, as Array.from does.
      case "minLength":
        if (typeof value === "string" && Array.from(value).length < (rule as number)) {
          problems.push(`${path}: shorter than ${String(rule)}`);
        }
        break;
      case "pattern":
        if (typeof value === "string" && !new RegExp(rule as string, "u").test(value)) {
          problems.push(`${path}: does not match ${String(rule)}`);
        }
        break;
      case "required":
        if (typeOf(value) === "object") {
          for (const name of rule as string[]) {
            if (!(name in (value as object))) problems.push(`${path}: missing ${name}`);
          }
        }
        break;
      case "properties":
        if (typeOf(value) === "object") {
          for (const [name, sub] of Object.entries(rule as Record<string, Schema>)) {
            if (name in (value as object)) {
              problems.push(
                ...check(sub, (value as Record<string, unknown>)[name], `${path}.${name}`),
              );
            }
          }
        }
        break;
      case "additionalProperties":
        if (rule !== false) throw new Error("only additionalProperties: false is supported");
        if (typeOf(value) === "object") {
          const known = Object.keys((node.properties ?? {}) as object);
          for (const name of Object.keys(value as object)) {
            if (!known.includes(name)) problems.push(`${path}: unexpected property ${name}`);
          }
        }
        break;
      case "items":
        if (Array.isArray(value)) {
          value.forEach((item, index) => {
            problems.push(...check(rule as Schema, item, `${path}[${index}]`));
          });
        }
        break;
      case "oneOf": {
        const passing = (rule as Schema[]).filter((sub) => check(sub, value, path).length === 0);
        if (passing.length !== 1) {
          problems.push(`${path}: matches ${passing.length} of the oneOf branches, not exactly 1`);
        }
        break;
      }
      case "not":
        if (check(rule as Schema, value, path).length === 0)
          problems.push(`${path}: matches "not"`);
        break;
      case "if": {
        const branch = check(rule as Schema, value, path).length === 0 ? node.then : node.else;
        if (branch) problems.push(...check(branch as Schema, value, path));
        break;
      }
      default:
        throw new Error(`the schema checker does not implement "${key}" (at ${path})`);
    }
  }
  return problems;
}
