import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatPhone, validPhone } from '../lib/phone';
import { onRequestPost } from '../functions/api/bot-simulate.js';

describe('contact phone number', () => {
  it('keeps the right ten digits of a pasted number', () => {
    for (const raw of ['+1 (215) 555-0123', '1-215-555-0123', '215.555.0123', '2155550123']) {
      expect(formatPhone(raw)).toBe('(215) 555-0123');
      expect(validPhone(formatPhone(raw))).toBe(true);
    }
  });
  it('gets there however it is typed', () => {
    for (const typed of ['2155550123', '12155550123', '+12155550123', '+1 215 555 0123']) {
      let field = '';
      for (const key of typed) field = formatPhone(field + key);
      expect(field, typed).toBe('(215) 555-0123');
    }
  });
  it('leaves numbers from elsewhere alone, and never cuts one short', () => {
    expect(formatPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
    expect(validPhone('+44 20 7946 0958')).toBe(true);
    expect(formatPhone('215555012399')).toBe('215555012399');
    for (const bad of ['215555012399', '(121) 555-5012', '555-0123', 'call me']) expect(validPhone(bad), bad).toBe(false);
  });
});

describe('response headers', () => {
  const rules: { path: string; headers: string[] }[] = [];
  for (const line of readFileSync('public/_headers', 'utf8').split(/\r?\n/)) {
    if (line.startsWith('/')) rules.push({ path: line.trim(), headers: [] });
    else if (/^\s+\S/.test(line)) rules.at(-1)!.headers.push(line.trim());
  }
  const matching = (url: string) => rules.filter(r => new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '.*') + '$').test(url));
  const files = (readdirSync('public', { recursive: true }) as string[]).map(f => '/' + f.replaceAll('\\', '/'));
  it('gives no file two cache rules, which Cloudflare would join together', () => {
    for (const url of [...files, '/', '/bots', '/vinyl', '/_astro/a.js']) expect(matching(url).flatMap(r => r.headers).filter(h => h.startsWith('Cache-Control')).length, url).toBeLessThan(2);
  });
  it('protects every page', () => {
    for (const url of ['/', '/bots', '/vinyl']) expect(matching(url).flatMap(r => r.headers).join()).toMatch(/nosniff.*DENY.*Content-Security-Policy/);
  });
});

describe('bot simulator', () => {
  let visitor = 0;
  const send = async (body: object, clientAddress = 'v' + visitor++) => {
    const res = await onRequestPost({ request: new Request('http://x/', { method: 'POST', body: JSON.stringify(body), headers: { 'cf-connecting-ip': clientAddress } }) });
    return { status: res.status, ...await res.json() };
  };
  const pools = { cards: ['TEST-CARD-0001,000'], emails: { main: ['a@example.test'], pump_20off25: [], pump_25off: [] } };
  it('runs admin commands for the demo admin only', async () => {
    expect((await send({ command: '/vcc', pools })).response).toMatch(/not authorized/i);
    const admin = await send({ command: '/vcc', pools, demoAdmin: true });
    expect(admin.response).not.toMatch(/not authorized/i);
    expect(admin.updatedPools.cards).toHaveLength(0);
  });
  it('survives odd input', async () => {
    for (const body of [
      { command: '/vcc', demoAdmin: true, pools: { cards: [42, null], emails: 'x' } },
      { command: '/fusion_assist', pools: { cards: [{}], emails: [1] } },
      { command: '/add_card', demoAdmin: true, pools, params: { number: 4242, cvv: 123 } },
      { command: '/add_card', demoAdmin: true, pools, params: { number: { a: 1 }, cvv: 1 } },
    ]) expect((await send(body)).status).toBeLessThan(500);
  });
  it('allows a normal amount of clicking', async () => {
    const seen = [];
    for (let i = 0; i < 31; i++) seen.push((await send({ command: '/payments' }, 'one')).status);
    expect(seen.slice(0, 30).every(s => s === 200)).toBe(true);
    expect(seen[30]).toBe(429);
  });
});
