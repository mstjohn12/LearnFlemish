// End-to-end smoke test: plays through lessons, a speaking exercise (fake mic),
// a scenario, the Family Lab and every tab on mobile + desktop viewports.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:5173';
const OUT = process.env.SHOTS || 'test-results';
mkdirSync(OUT, { recursive: true });
const errors = [];
let failures = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) failures++; };

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, permissions: ['microphone'] });
  const page = await ctx.newPage();
  await page.addLocatorHandler(page.getByRole('dialog', { name: 'New badge!' }), async () => {
    badgesSeen++;
    await page.getByRole('button', { name: 'Nice!' }).click();
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.googleapis|ERR_|Failed to load resource|api\/health/.test(m.text())) errors.push(`console: ${m.text()}`); });
  return page;
}

let madeMistake = false;
let badgesSeen = 0;
async function playLesson(page, label) {
  await page.getByRole('progressbar', { name: 'Lesson progress' }).waitFor();
  for (let step = 0; step < 60; step++) {
    await page.waitForTimeout(120);
    if (await page.getByText(/Lesson complete!|Checkpoint passed!/).isVisible().catch(() => false)) { ok(true, `${label}: completed in ${step} steps`); return true; }
    if (await page.getByText('Out of hearts').isVisible().catch(() => false)) { ok(false, `${label}: ran out of hearts`); return false; }
    const reveal = page.getByRole('button', { name: 'Reveal meaning' });
    if (await reveal.isVisible().catch(() => false)) { await reveal.click(); await page.getByRole('button', { name: /Easy/ }).click(); continue; }
    const mic = page.getByRole('button', { name: 'Start recording' });
    if (await mic.isVisible().catch(() => false)) {
      await mic.click();
      await page.waitForTimeout(1500);
      const stop = page.getByRole('button', { name: 'Stop recording' });
      if (await stop.isVisible().catch(() => false)) await stop.click();
      await page.waitForTimeout(500);
      const nailed = page.getByRole('button', { name: 'Nailed it' });
      const cont = page.getByRole('button', { name: 'Continue' });
      await Promise.race([nailed.waitFor({ timeout: 12000 }), cont.waitFor({ timeout: 12000 })]).catch(() => {});
      if (await nailed.isVisible().catch(() => false)) await nailed.click();
      await page.getByRole('button', { name: 'Continue' }).click();
      continue;
    }
    const skip = page.getByRole('button', { name: /Skip for now|Can’t speak now/ });
    const cur = await page.evaluate(() => window.__taaydEx);
    if (!cur) { if (await skip.isVisible().catch(() => false)) await skip.click(); continue; }
    const { ex, entry } = cur;
    const wrongOnce = !madeMistake && (ex.type === 'mc' || ex.type === 'listen');
    const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '');
    const choices = page.locator('button:has(> span.grid)');
    if (ex.type === 'mc' || ex.type === 'listen') {
      let i = ex.options.indexOf(ex.entry);
      if (wrongOnce) { i = (i + 1) % ex.options.length; madeMistake = true; }
      await choices.nth(i).click({ timeout: 5000 }).catch(async (e) => { console.log('DEBUG', ex.type, i, await choices.count(), JSON.stringify(ex).slice(0, 200), page.url()); await page.screenshot({ path: `${OUT}/debug.png` }); throw e; });
    } else if (ex.type === 'fill') {
      const toks = entry.dialect.replace(/[!?.,]/g, '').split(/\s+/);
      await choices.nth(ex.options.findIndex((o) => norm(o) === norm(toks[ex.blank]))).click();
    } else if (ex.type === 'translate') {
      await page.getByLabel('Your translation').fill(entry.dialect);
    } else if (ex.type === 'build') {
      const toks = entry.dialect.replace(/[!?.,]/g, '').split(/\s+/);
      for (const t of toks) await page.locator('.flex-wrap.justify-center button:not([disabled])', { hasText: t }).filter({ hasText: new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click();
    }
    const check = page.getByRole('button', { name: 'Check' });
    if (await check.isEnabled().catch(() => false)) {
      await check.click();
      await page.getByRole('button', { name: 'Continue' }).click();
    }
  }
  ok(false, `${label}: did not finish`);
  return false;
}

// ---------- mobile ----------
{
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(BASE);
  await page.getByText('Hello, Waregem').first().waitFor();
  await page.screenshot({ path: `${OUT}/01-path-mobile.png` });
  ok(await page.getByText('Start').first().isVisible(), 'path shows START on current node');

  await page.getByRole('button', { name: /Greetings – lesson – current/ }).click();
  await page.getByRole('button', { name: 'Reveal meaning' }).waitFor();
  await page.screenshot({ path: `${OUT}/02-flashcard.png` });
  ok(await page.getByText('goenda').first().isVisible(), 'flashcard shows dialect word');
  ok(await page.getByText(/synthetic|No audio yet/).first().isVisible(), 'audio source is labelled honestly');
  await playLesson(page, 'lesson hello-1');
  await page.screenshot({ path: `${OUT}/03-complete.png` });
  await page.getByRole('button', { name: 'Continue' }).click();

  // lesson 2 unlocked
  ok(await page.getByRole('button', { name: /Thank you! – lesson – current/ }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'next lesson unlocked');
  await page.getByRole('button', { name: /Thank you! – lesson – current/ }).click();
  await playLesson(page, 'lesson hello-2');
  await page.getByRole('button', { name: 'Continue' }).click();

  // speaking lesson with fake mic
  await page.getByRole('button', { name: /Say it out loud – speaking – current/ }).click();
  for (let i = 0; i < 6; i++) {
    const reveal = page.getByRole('button', { name: 'Reveal meaning' });
    if (await reveal.isVisible().catch(() => false)) { await reveal.click(); await page.getByRole('button', { name: /Easy/ }).click(); }
    else break;
  }
  await page.getByRole('button', { name: 'Start recording' }).waitFor();
  await page.screenshot({ path: `${OUT}/04-speak.png` });
  await page.getByRole('button', { name: 'Start recording' }).click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/05-recording.png` });
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await Promise.race([
    page.getByRole('button', { name: 'Nailed it' }).waitFor({ timeout: 15000 }),
    page.getByText(/Uitstekend|Getting closer|Keep going/).waitFor({ timeout: 15000 }),
  ]).catch(() => {});
  await page.screenshot({ path: `${OUT}/06-speak-result.png` });
  const selfMode = await page.getByRole('button', { name: 'Nailed it' }).isVisible().catch(() => false);
  ok(selfMode || await page.getByText(/Uitstekend|Getting closer|Keep going/).isVisible(), `speaking flow produced ${selfMode ? 'self-assessment (no recogniser/reference)' : 'a score'}`);
  if (selfMode) await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/07-speak-scored.png` });
  ok(await page.getByText(/Best:|Your recording/).first().isVisible(), 'score card with playback shown');
  await page.goto(`${BASE}/#/learn`);

  // scenario
  await page.goto(`${BASE}/#/scenario/scn-inlaws`);
  await page.getByText(/You ring the bell/).waitFor();
  for (let i = 0; i < 30; i++) {
    const fin = page.getByText('Conversation complete!');
    if (await fin.isVisible().catch(() => false)) break;
    const opt = page.locator('button.block').first();
    if (await opt.isVisible().catch(() => false) && await page.getByRole('button', { name: /Continue|Finish/ }).isDisabled().catch(() => false)) await opt.click();
    await page.getByRole('button', { name: /Continue|Finish/ }).click();
  }
  ok(await page.getByText('Conversation complete!').isVisible(), 'scenario completes');
  await page.screenshot({ path: `${OUT}/08-scenario-done.png` });

  for (const tab of ['practice', 'words', 'family', 'profile']) {
    await page.goto(`${BASE}/#/${tab}`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/10-${tab}-mobile.png`, fullPage: false });
  }
  // dictionary detail
  await page.goto(`${BASE}/#/words`);
  await page.getByLabel('Search').fill('brouwk');
  await page.getByRole('button', { name: /brouwk/ }).click();
  ok(await page.getByText(/Taal en Tongval/).isVisible(), 'dictionary entry shows academic source');
  await page.screenshot({ path: `${OUT}/11-entry.png` });

  // family lab: add a word
  await page.goto(`${BASE}/#/family`);
  await page.getByRole('button', { name: '+ Add a word' }).click();
  await page.getByPlaceholder("e.g. 'k zien oe geirn").fill('testwoord een');
  await page.getByLabel('English meaning *').fill('test word one');
  await page.getByRole('button', { name: 'Save word' }).click();
  await page.getByRole('button', { name: '+ Add a word' }).click();
  await page.getByPlaceholder("e.g. 'k zien oe geirn").fill('testwoord twee');
  await page.getByLabel('English meaning *').fill('test word two');
  await page.getByRole('button', { name: 'Save word' }).click();
  ok(await page.getByText('Family words').first().isVisible(), 'family words counter');
  // verify + record a base entry
  await page.getByRole('button', { name: /taayd/ }).first().click();
  await page.getByRole('button', { name: 'Yes, exactly' }).click();
  await page.getByRole('button', { name: '● Record native speaker' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '■ Stop' }).click();
  await page.getByRole('button', { name: 'Save recording' }).click();
  await page.getByText('Recording saved').waitFor();
  ok(true, 'native recording saved in Family Lab');
  await page.screenshot({ path: `${OUT}/12-family-verify.png` });
  await page.getByRole('button', { name: 'Done' }).click();

  // now speaking 'taayd' should use the family recording and acoustic comparison
  await page.goto(`${BASE}/#/words`);
  await page.getByLabel('Search').fill('taayd');
  await page.getByRole('button', { name: /taayd/ }).click();
  ok(await page.getByText(/Native Waregem speaker/).waitFor({ timeout: 5000 }).then(() => true, () => false), 'family recording becomes the audio source');
  await page.reload();
  await page.goto(`${BASE}/#/learn`);
  ok(await page.getByText('Added & verified by your family').waitFor({ timeout: 8000 }).then(() => true, () => false), 'family unit appears in path after reload (persistence)');
  await page.goto(`${BASE}/#/lesson/sound-speak-1`);
  for (let i = 0; i < 6; i++) {
    const reveal = page.getByRole('button', { name: 'Reveal meaning' });
    if (await reveal.isVisible().catch(() => false)) { await reveal.click(); await page.getByRole('button', { name: /Easy/ }).click(); } else break;
  }
  // advance to taayd speak exercise
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: 'Start recording' }).waitFor();
    const isTaayd = await page.getByLabel('Target phrase').getByText('taayd', { exact: true }).isVisible().catch(() => false);
    if (isTaayd) break;
    await page.getByRole('button', { name: 'Can’t speak now' }).click();
    const reveal = page.getByRole('button', { name: 'Reveal meaning' });
    if (await reveal.isVisible().catch(() => false)) { await reveal.click(); await page.getByRole('button', { name: /Easy/ }).click(); }
  }
  await page.getByRole('button', { name: 'Start recording' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await page.getByText(/Uitstekend|Getting closer|Keep going/).waitFor({ timeout: 20000 }).catch(() => {});
  const acousticShown = await page.getByText(/Compared with a native recording/).isVisible().catch(() => false);
  ok(acousticShown, 'acoustic comparison against native recording runs');
  await page.screenshot({ path: `${OUT}/13-acoustic-result.png`, fullPage: true });
  await page.context().close();
}

// ---------- desktop ----------
{
  const page = await newPage({ width: 1366, height: 860 });
  await page.goto(BASE);
  await page.getByText('Hello, Waregem').first().waitFor();
  await page.screenshot({ path: `${OUT}/20-path-desktop.png` });
  ok(await page.getByText('Daily challenge').isVisible(), 'desktop side panel visible');
  await page.getByRole('button', { name: /Guide/ }).first().click();
  await page.screenshot({ path: `${OUT}/21-guide.png` });
  await page.context().close();
}

await browser.close();
ok(badgesSeen > 0, `badges awarded (${badgesSeen} badge popups)`);
ok(errors.length === 0, `no runtime errors${errors.length ? ':\n  ' + errors.join('\n  ') : ''}`);
console.log(failures ? `\n${failures} check(s) failed` : '\nAll e2e checks passed');
process.exit(failures ? 1 : 0);
