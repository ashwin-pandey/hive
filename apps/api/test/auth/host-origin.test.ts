import { describe, it, expect } from 'vitest';
import { isAllowedHost, isAllowedOrigin } from '../../src/auth/host-origin';

describe('isAllowedHost', () => {
  it('accepts 127.0.0.1:<port> and localhost:<port>, case-insensitively', () => {
    expect(isAllowedHost('127.0.0.1:8787', 8787)).toBe(true);
    expect(isAllowedHost('localhost:8787', 8787)).toBe(true);
    expect(isAllowedHost('LocalHost:8787', 8787)).toBe(true);
  });
  it('rejects a missing host, a bare host, another port, [::1] and other names', () => {
    expect(isAllowedHost(undefined, 8787)).toBe(false);
    expect(isAllowedHost('127.0.0.1', 8787)).toBe(false);
    expect(isAllowedHost('127.0.0.1:8788', 8787)).toBe(false);
    expect(isAllowedHost('[::1]:8787', 8787)).toBe(false);
    expect(isAllowedHost('evil.example:8787', 8787)).toBe(false);
    expect(isAllowedHost('127.0.0.1:8787.evil.com', 8787)).toBe(false);
  });
});

describe('isAllowedOrigin', () => {
  it('allows a missing Origin', () => {
    expect(isAllowedOrigin(undefined, '127.0.0.1:8787')).toBe(true);
  });
  it('allows exactly http://<host>', () => {
    expect(isAllowedOrigin('http://127.0.0.1:8787', '127.0.0.1:8787')).toBe(true);
    expect(isAllowedOrigin('http://localhost:8787', 'localhost:8787')).toBe(true);
  });
  it('rejects null, another port, https, and a different host name', () => {
    expect(isAllowedOrigin('null', '127.0.0.1:8787')).toBe(false);
    expect(isAllowedOrigin('http://127.0.0.1:9999', '127.0.0.1:8787')).toBe(false);
    expect(isAllowedOrigin('https://127.0.0.1:8787', '127.0.0.1:8787')).toBe(false);
    expect(isAllowedOrigin('http://localhost:8787', '127.0.0.1:8787')).toBe(false);
    expect(isAllowedOrigin('http://127.0.0.1:8787/', '127.0.0.1:8787')).toBe(false);
  });
});
