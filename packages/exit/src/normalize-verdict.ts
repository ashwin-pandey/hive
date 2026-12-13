import { z } from 'zod';
import type { QaVerdict } from '@orch/core/types';
import { VerdictError } from './verdict-error';

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const MAX_ITEMS = 50;

// Cuts overlong text instead of rejecting it. Values of the wrong type are left alone so validation reports them.
function truncate(raw: unknown): unknown {
  if (!isPlainObject(raw)) return raw;
  const out: Record<string, unknown> = { ...raw };
  if (typeof out.summary === 'string') out.summary = out.summary.slice(0, 2000);
  if (Array.isArray(out.findings)) {
    out.findings = out.findings.slice(0, MAX_ITEMS).map((f: unknown) => {
      if (!isPlainObject(f)) return f;
      const g: Record<string, unknown> = { ...f };
      if (typeof g.reason === 'string') g.reason = g.reason.slice(0, 1000);
      if (typeof g.file === 'string') g.file = g.file.slice(0, 300);
      return g;
    });
  }
  if (Array.isArray(out.tests_added)) {
    out.tests_added = out.tests_added
      .slice(0, MAX_ITEMS)
      .map((t: unknown) => (typeof t === 'string' ? t.slice(0, 300) : t));
  }
  return out;
}

const finding = z
  .object({
    severity: z.enum(['info', 'low', 'medium', 'high']),
    file: z.string().max(300).nullable(),
    line: z.number().int().min(1).nullable(),
    reason: z.string().min(1).max(1000),
  })
  .strict();

const verdictSchema = z
  .object({
    verdict: z.enum(['pass', 'fail']),
    summary: z.string().min(1).max(2000),
    findings: z.array(finding).max(MAX_ITEMS),
    tests_added: z.array(z.string().min(1).max(300)).max(MAX_ITEMS),
  })
  .strict();

const fmt = (p: ReadonlyArray<PropertyKey>) =>
  p.reduce<string>((a, k) => (typeof k === 'number' ? `${a}[${k}]` : `${a}.${String(k)}`), '$');

/** Truncates overlong text in an untrusted QA verdict, then validates it. Throws VerdictError when invalid. */
export function normalizeVerdict(raw: unknown): QaVerdict {
  const result = verdictSchema.safeParse(truncate(raw));
  if (!result.success) {
    throw new VerdictError(result.error.issues.map((i) => `${fmt(i.path)}: ${i.message}`));
  }
  const v = result.data;
  return {
    verdict: v.verdict,
    summary: v.summary,
    findings: v.findings.map((f) => ({
      severity: f.severity,
      file: f.file,
      line: f.line,
      reason: f.reason,
    })),
    tests_added: [...v.tests_added],
  };
}
