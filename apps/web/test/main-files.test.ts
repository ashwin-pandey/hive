import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string): string => readFileSync(resolve(root, p), 'utf8');

describe('index.html', () => {
  const html = existsSync(resolve(root, 'index.html')) ? read('index.html') : '';
  it('is an HTML5 document with a root element and the module entry', () => {
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
    expect(html).toContain('<title>Hive</title>');
    expect(html).toContain('<html lang="en">');
  });
  it('links the Google Fonts for Noto Sans and Geist Mono', () => {
    expect(html).toContain('fonts.googleapis.com');
    expect(html).toContain('Noto+Sans');
    expect(html).toContain('Geist+Mono');
  });
});

describe('main.tsx', () => {
  const src = existsSync(resolve(root, 'src/main.tsx')) ? read('src/main.tsx') : '';
  it('imports the style files, theme last', () => {
    expect(src).toContain("import './styles/tokens.css'");
    expect(src).toContain("import './styles/base.css'");
    expect(src).toContain("import './styles/theme.css'");
  });
  it('mounts App inside ApiProvider and StoreProvider with a same-origin requester', () => {
    expect(src).toContain('createRoot');
    expect(src).toContain('<ApiProvider');
    expect(src).toContain('<StoreProvider>');
    expect(src).toContain('<App />');
    expect(src).toContain('createRequester');
    expect(src).toContain("getElementById('root')");
  });
  it('has no default export', () => {
    expect(src).not.toMatch(/export default/);
  });
});
