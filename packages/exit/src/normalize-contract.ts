import { z } from 'zod';
import type { CheckExpect, ContractCheck, ExitContract } from '@orch/core/types';
import { ContractError } from './contract-error';

const fmt = (p: ReadonlyArray<PropertyKey>) => p.reduce<string>((a, k) => (typeof k === 'number' ? `${a}[${k}]` : `${a}.${String(k)}`), '$');

const hasControl = (s: string): boolean => {
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) < 32) return true;
  }
  return false;
};

const hasDotDotSegment = (s: string): boolean => s.split('/').includes('..');

const globItem = z
  .string()
  .min(1)
  .max(200)
  .refine((s) => !s.startsWith('/') && !s.startsWith('!') && !s.startsWith('./'), 'must not start with /, ! or ./')
  .refine((s) => !hasDotDotSegment(s), 'must not contain a path segment equal to ..')
  .refine((s) => !s.includes('\\') && !hasControl(s), 'must not contain a backslash or a control character');

const pathItem = z
  .string()
  .min(1)
  .max(200)
  .refine((s) => !s.startsWith('/') && !s.startsWith('./'), 'must not start with / or ./')
  .refine((s) => !hasDotDotSegment(s), 'must not contain a path segment equal to ..')
  .refine((s) => !s.includes('\\') && !hasControl(s), 'must not contain a backslash or a control character')
  .refine((s) => !/[*?[\]{}!]/.test(s), 'must not contain any of * ? [ ] { } !');

const expectSchema = z
  .object({
    exit: z.number().int().min(0).max(255).optional(),
    stdout_contains: z.string().min(1).max(500).optional(),
    stdout_regex: z.string().min(1).max(500).optional(),
  })
  .strict()
  .refine(
    (e) => e.exit !== undefined || e.stdout_contains !== undefined || e.stdout_regex !== undefined,
    'must contain at least one of exit, stdout_contains, stdout_regex',
  );

const checkSchema = z
  .object({
    id: z.string().min(1).max(40).regex(/^[a-z0-9_-]+$/, 'must match ^[a-z0-9_-]+$'),
    label: z.string().min(1).max(120),
    argv: z.array(z.string().max(1000)).min(1).max(64),
    expect: expectSchema,
    timeout_s: z.number().int().min(1).max(3600).optional(),
  })
  .strict();

const contractSchema = z
  .object({
    scope: z
      .object({
        allow: z.array(globItem).min(1).max(50),
        deny: z.array(globItem).max(50).optional(),
      })
      .strict(),
    protected: z.array(globItem).max(100).optional(),
    creates: z.array(pathItem).max(50).optional(),
    allow_empty: z.boolean().optional(),
    checks: z.array(checkSchema).min(1).max(20),
  })
  .strict();

/** Validates an untrusted contract object and returns a complete ExitContract with every default filled. */
export function normalizeContract(raw: unknown): ExitContract {
  const result = contractSchema.safeParse(raw);
  if (!result.success) {
    throw new ContractError(result.error.issues.map((issue) => `${fmt(issue.path)}: ${issue.message}`));
  }
  const data = result.data;

  const checks: ContractCheck[] = data.checks.map((check) => {
    const ex: CheckExpect = {};
    if (check.expect.exit !== undefined) ex.exit = check.expect.exit;
    if (check.expect.stdout_contains !== undefined) ex.stdout_contains = check.expect.stdout_contains;
    if (check.expect.stdout_regex !== undefined) ex.stdout_regex = check.expect.stdout_regex;
    return {
      id: check.id,
      label: check.label,
      argv: [...check.argv],
      expect: ex,
      timeout_s: check.timeout_s ?? 300,
    };
  });

  return {
    scope: {
      allow: [...data.scope.allow],
      deny: [...(data.scope.deny ?? [])],
    },
    protected: [...(data.protected ?? [])],
    creates: [...(data.creates ?? [])],
    allow_empty: data.allow_empty ?? false,
    checks,
  };
}
