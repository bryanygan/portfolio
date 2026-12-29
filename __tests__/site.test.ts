import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatPhone, validEmail, validPhone } from '../lib/contact';
import { MAX_LENGTH, parseCommand } from '../src/components/BotSimulator/parse';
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

describe('contact email', () => {
  it('needs somewhere to reply to', () => {
    for (const good of ['sam@example.com', ' sam@example.com ', 'a.b+c@mail.example.co.uk']) expect(validEmail(good), good).toBe(true);
    for (const bad of ['', '   ', 'sam', 'sam@example', 'sam@example.', 'sam@.com', 'a b@example.com', 'a@b@example.com']) expect(validEmail(bad), bad).toBe(false);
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
  it('answers every admin command without pools', async () => {
    const file = { name: 'cards.txt', content: '4111111111111111,123\na@example.com' };
    for (const command of ['/bulk_cards', '/remove_bulk_cards', '/bulk_emails_main', '/remove_bulk_emails', '/add_card', '/add_email', '/vcc', '/pump_order', '/reorder', '/z'])
      expect((await send({ command, demoAdmin: true, params: { file, number: '4111111111111111', cvv: '123', email: 'a@example.com', tip: '2' } })).status, command).toBe(200);
  });
  it('explains messages it can’t use', async () => {
    expect((await send({ command: 'hello there friend' })).response).toMatch(/slash/);
    expect((await send({ command: 'a'.repeat(MAX_LENGTH + 1) })).response).toMatch(/too long/);
    expect((await send({ command: '/help' + ' '.repeat(MAX_LENGTH - 5) })).status).toBe(200);
  });
  it('stops reading a body that is too long, even when sent in chunks', async () => {
    let sent = 0;
    const body = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(64 * 1024).fill(32)); if (++sent > 100) c.close(); } });
    const res = await onRequestPost({ request: new Request('http://x/', { method: 'POST', body, duplex: 'half' } as RequestInit) });
    expect(res.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });
  it('keeps the whole of what was typed', () => {
    expect(parseCommand(' hello there: friend ')).toEqual({ command: 'hello there: friend', params: {} });
    expect(parseCommand('/z order_text:"2 items: $5.00" vip:true')).toEqual({ command: '/z', params: { order_text: '2 items: $5.00', vip: 'true' } });
    expect(parseCommand('/add_email email:a@example.com pool:main').params).toEqual({ email: 'a@example.com', pool: 'main' });
  });
  it('allows a normal amount of clicking', async () => {
    const seen = [];
    for (let i = 0; i < 31; i++) seen.push((await send({ command: '/payments' }, 'one')).status);
    expect(seen.slice(0, 30).every(s => s === 200)).toBe(true);
    expect(seen[30]).toBe(429);
  });
});
