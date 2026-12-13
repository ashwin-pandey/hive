import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface FixtureResponse {
  operationId: string;
  status: number;
  path: string;
  body: unknown;
  headers?: Record<string, string>;
}
export interface Fixture {
  name: string;
  description: string;
  responses: FixtureResponse[];
}
export type FixtureName = 'empty' | 'running' | 'needs-you' | 'limit-banner' | 'plan-review';

export function loadFixture(name: FixtureName): Fixture {
  const file = resolve(dirname(fileURLToPath(import.meta.url)), '../../fixtures', `${name}.json`);
  return JSON.parse(readFileSync(file, 'utf8')) as Fixture;
}

/** Body of the first response with this operationId (throws when absent). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fixtureBody<T = any>(name: FixtureName, operationId: string): T {
  const hit = loadFixture(name).responses.find((r) => r.operationId === operationId);
  if (!hit) throw new Error(`fixture ${name} has no ${operationId}`);
  return hit.body as T;
}
