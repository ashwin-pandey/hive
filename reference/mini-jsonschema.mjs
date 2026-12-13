// Minimal JSON Schema validator (no dependencies). Supported keywords:
// type (string|number|integer|boolean|object|array|null or array of these), enum, const, required, properties,
// additionalProperties (boolean or schema), items, minItems, maxItems, minLength, maxLength, pattern,
// minimum, maximum, oneOf, anyOf, allOf, not, $ref (same-document "#/..." only), $defs/definitions.
// Usage: import { validate } from './mini-jsonschema.mjs'; const errors = validate(schema, value); // [] when valid
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const isType = (v, t) => (t === 'number' ? typeof v === 'number' : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t);

function resolve(root, ref) {
  if (!ref.startsWith('#/')) throw new Error('only same-document $ref supported: ' + ref);
  let cur = root;
  for (const part of ref.slice(2).split('/')) cur = cur?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  if (cur === undefined) throw new Error('unresolved $ref ' + ref);
  return cur;
}

export function validate(schema, value, root = schema, path = '$') {
  const errs = [];
  if (schema === true || schema === undefined) return errs;
  if (schema === false) return [`${path}: not allowed`];
  if (schema.$ref) return validate(resolve(root, schema.$ref), value, root, path);
  const types = schema.type === undefined ? null : Array.isArray(schema.type) ? schema.type : [schema.type];
  if (types && !types.some((t) => isType(value, t))) return [`${path}: expected ${types.join('|')}, got ${typeOf(value)}`];
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) errs.push(`${path}: not in enum ${JSON.stringify(schema.enum)}`);
  if ('const' in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) errs.push(`${path}: must equal ${JSON.stringify(schema.const)}`);
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errs.push(`${path}: shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errs.push(`${path}: longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${path}: does not match ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errs.push(`${path}: below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errs.push(`${path}: above ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errs.push(`${path}: fewer than ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errs.push(`${path}: more than ${schema.maxItems} items`);
    if (schema.items) value.forEach((v, i) => errs.push(...validate(schema.items, v, root, `${path}[${i}]`)));
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const k of schema.required ?? []) if (!(k in value)) errs.push(`${path}: missing required "${k}"`);
    const props = schema.properties ?? {};
    for (const [k, v] of Object.entries(value)) {
      if (k in props) errs.push(...validate(props[k], v, root, `${path}.${k}`));
      else if (schema.additionalProperties === false) errs.push(`${path}: unexpected property "${k}"`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') errs.push(...validate(schema.additionalProperties, v, root, `${path}.${k}`));
    }
  }
  if (schema.allOf) for (const s of schema.allOf) errs.push(...validate(s, value, root, path));
  if (schema.anyOf && !schema.anyOf.some((s) => validate(s, value, root, path).length === 0)) errs.push(`${path}: matches none of anyOf`);
  if (schema.oneOf) { const n = schema.oneOf.filter((s) => validate(s, value, root, path).length === 0).length; if (n !== 1) errs.push(`${path}: matches ${n} of oneOf (need exactly 1)`); }
  if (schema.not && validate(schema.not, value, root, path).length === 0) errs.push(`${path}: matches a "not" schema`);
  return errs;
}

// Checks every examples/valid-*.json passes and every examples/invalid-*.json fails for a schema file.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
export function checkExamples(schemaPath, examplesDir, prefix) {
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
  const problems = [];
  if (!existsSync(examplesDir)) return [`${examplesDir} missing`];
  const files = readdirSync(examplesDir).filter((f) => f.startsWith(prefix + '-') && f.endsWith('.json'));
  const valid = files.filter((f) => f.includes('-valid-')), invalid = files.filter((f) => f.includes('-invalid-'));
  if (valid.length < 2) problems.push(`${prefix}: need at least 2 valid examples`);
  if (invalid.length < 2) problems.push(`${prefix}: need at least 2 invalid examples`);
  for (const f of valid) { const e = validate(schema, JSON.parse(readFileSync(join(examplesDir, f), 'utf8'))); if (e.length) problems.push(`${f} should be valid: ${e[0]}`); }
  for (const f of invalid) { const e = validate(schema, JSON.parse(readFileSync(join(examplesDir, f), 'utf8'))); if (!e.length) problems.push(`${f} should be invalid but passed`); }
  return problems;
}
