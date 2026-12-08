/* global document */
// Screenshots of the built app with made-up fixture data, for the README and for
// checking layouts. Every request to Supabase is answered from
// scripts/fixtures/screenshot-data.json; nothing reaches the real project.
//
//   npm run build && node scripts/screenshots.mjs [outdir]
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// Playwright is not a project dependency; use the copy installed on the machine.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = new URL('..', import.meta.url).pathname;
const out = process.argv[2] ?? `${root}docs/screenshots`;
mkdirSync(out, { recursive: true });
const fx = JSON.parse(readFileSync(`${root}scripts/fixtures/screenshot-data.json`, 'utf8'));
const cfg = JSON.parse(readFileSync(`${root}config/supabase.public.json`, 'utf8'));
const ref = new URL(cfg.url).hostname.split('.')[0];
const USER = { id: '00000000-0000-4000-8000-0000000000f1', email: 'owner@example.test' };

const server = spawn('npx', ['vite', 'preview', '--port', '4319', '--strictPort'], { cwd: root, stdio: 'ignore', detached: true });
await new Promise((r) => setTimeout(r, 2500));

const days = new Map(fx.days.map((d) => [d.log_date, d]));
// Fresh copies per run: the app applies its habit layout through PATCH and POST below.
let habits = structuredClone(fx.habits);

async function mock(page) {
  await page.route(`${cfg.url}/**`, async (route) => {
    const url = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const p = url.pathname;
    if (p.endsWith('/rpc/bootstrap_user')) return json({ timezone: 'Asia/Kolkata', habits: fx.habits.length, rules: 15 });
    if (p.endsWith('/rest/v1/habits')) {
      const method = route.request().method();
      if (method === 'PATCH') {
        const id = url.searchParams.get('id')?.replace('eq.', '');
        const row = habits.find((h) => h.id === id);
        Object.assign(row, route.request().postDataJSON());
        return json(row);
      }
      if (method === 'POST') {
        const row = { id: crypto.randomUUID(), options: null, unit: null, step: null, min_value: null, max_value: null, show_when: null, archived: false, ...route.request().postDataJSON() };
        habits.push(row);
        return json(row, 201);
      }
      return json(habits);
    }
    if (p.endsWith('/rest/v1/score_rules')) return json(fx.rules);
    if (p.endsWith('/rest/v1/day_logs')) {
      const eq = url.searchParams.get('log_date');
      if (eq?.startsWith('eq.')) {
        const d = days.get(eq.slice(3));
        return json(d ? [d] : []);
      }
      return json([...days.values()]);
    }
    if (p.endsWith('/rpc/set_entry') || p.endsWith('/rpc/set_day_type')) {
      // A screenshot mock only: echoes the value back with the old score. The real server scores it.
      const body = route.request().postDataJSON();
      const d = days.get(body.p_date) ?? { log_date: body.p_date, day_type: null, data: {}, score: 0, score_breakdown: [] };
      if ('p_day_type' in body) d.day_type = body.p_day_type;
      else if (body.p_value === null || body.p_value === false) delete d.data[body.p_key];
      else d.data[body.p_key] = body.p_value;
      days.set(body.p_date, d);
      return json(d);
    }
    if (p.includes('/auth/v1/')) return json({});
    return route.abort();
  });
}

const session = {
  access_token: 'fixture.fixture.fixture',
  refresh_token: 'fixture',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4102444800,
  user: { ...USER, aud: 'authenticated', role: 'authenticated' },
};

const browser = await chromium.launch();
async function shoot(name, { width = 390, height = 844, signedIn = true, act, time = '2026-12-08T20:30:00+05:30' } = {}) {
  habits = structuredClone(fx.habits);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: 'dark', isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(time) });
  await mock(page);
  if (signedIn) {
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value);
      },
      [`sb-${ref}-auth-token`, JSON.stringify(session)],
    );
  }
  await page.goto('http://localhost:4319/');
  await page.waitForTimeout(1500);
  if (act) await act(page);
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) console.warn(`${name}: horizontal overflow of ${overflow}px`);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  await ctx.close();
}

try {
  await shoot('today-dark');
  await shoot('today-new-morning', { time: '2026-12-09T07:30:00+05:30' });
  await shoot('today-375-scrolled', { width: 375, height: 812, act: (p) => p.mouse.wheel(0, 700) });
  await shoot('history', { act: (p) => p.getByRole('button', { name: 'History' }).click() });
  await shoot('settings', { act: (p) => p.getByRole('button', { name: 'Settings' }).click() });
  await shoot('sign-in', { signedIn: false });
  await shoot('today-mac', { width: 1280, height: 800 });
} finally {
  await browser.close();
  process.kill(-server.pid);
}
console.log(`Screenshots in ${out}`);
