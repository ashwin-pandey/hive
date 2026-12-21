import { z } from 'zod';

const relPath = z.string().min(1).max(200).regex(/^(?!\/)(?!.*\.\.)[^\s]+$/);

const contractCheck = z.strictObject({
  id: z.string().min(1).max(40).regex(/^[a-z0-9_-]+$/),
  label: z.string().min(1).max(120),
  argv: z.array(z.string().min(1).max(500)).min(1).max(30),
  expect: z
    .strictObject({
      exit: z.number().int().min(0).max(255).optional(),
      stdout_contains: z.string().min(1).max(300).optional(),
    })
    .refine((e) => e.exit !== undefined || e.stdout_contains !== undefined, {
      message: 'expect needs exit or stdout_contains',
    }),
  timeout_s: z.number().int().min(1).max(3600),
});

const exitContract = z.strictObject({
  scope: z.strictObject({
    allow: z.array(relPath).min(1).max(50),
    deny: z.array(relPath).max(50),
  }),
  protected: z.array(relPath).max(50),
  creates: z.array(relPath).max(50),
  allow_empty: z.boolean(),
  checks: z.array(contractCheck).min(1).max(10),
});

const planTask = z.strictObject({
  n: z.number().int().min(1).max(250),
  title: z.string().min(1).max(120),
  phase: z.string().max(40),
  description: z.string().min(1).max(2000),
  deps: z.array(z.number().int().min(1).max(250)).max(249),
  owns_shared: z.array(relPath).max(4),
  contract: exitContract,
});

export const planBodySchema = z.strictObject({
  tasks: z.array(planTask).min(1).max(250),
});
