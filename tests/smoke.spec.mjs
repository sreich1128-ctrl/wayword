// Two smoke checks for the release path (planning/decisions/0001-branch-checks-preview-merge.md).
// "The app opens" and "The main button works". Each starts with an empty browser, like a new visitor,
// and runs at phone size and at laptop size (playwright.config.mjs).
import { test, expect } from '@playwright/test';

// Files the app asks for that may not exist yet, by design: word timings are made per language by
// scripts/align-audio.mjs, and js/speech.js falls back to an estimate without them.
const OPTIONAL = [/\/content\/audio\/[^/]+\/timings\.json$/];
const optional = (url) => OPTIONAL.some((re) => re.test(url));

// Collects console errors, page crashes and failed loads from Wayword's own address.
function watch(page) {
  const problems = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource/.test(m.text()) && optional(m.location().url || '')) return;
    problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`crash: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith('http://localhost') && !optional(r.url())) problems.push(`${r.status()}: ${r.url()}`);
  });
  page.on('requestfailed', (r) => { if (r.url().startsWith('http://localhost')) problems.push(`failed: ${r.url()}`); });
  return problems;
}

test('the app opens', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  const stamps = page.locator('a[data-stamp]');
  await expect(stamps.first()).toBeVisible();
  expect(await stamps.count()).toBeGreaterThanOrEqual(9);
  await expect(page.locator('a[data-stamp][href="#/es"]')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(problems, problems.join('\n')).toEqual([]);
});

test('the main button works', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await page.locator('a[data-stamp][href="#/es"]').click();
  // The big "Start" on a language's home page, which opens today's session.
  const start = page.getByRole('link', { name: 'Start', exact: true });
  await expect(start).toBeVisible();
  await start.click();
  await expect(page).toHaveURL(/#\/es\/session/);
  // The session's first phrase: its counter, the phrase itself and the Next button.
  await expect(page.getByText(/1 of \d+/).first()).toBeVisible();
  await expect(page.locator('main article').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
  expect(problems, problems.join('\n')).toEqual([]);
});

// The computer layout (planning/decisions/0002-wide-screen-layout.md): the bottom bar is a side menu.
test('the app opens: the menu fits the screen size', async ({ page }, info) => {
  const problems = watch(page);
  await page.goto('/#/es');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav.getByRole('link', { name: 'Phrases' })).toBeVisible();
  const box = await nav.boundingBox();
  const view = page.viewportSize();
  if (info.project.name === 'computer') expect(box.x === 0 && box.height > view.height * 0.9, 'side menu down the left').toBe(true);
  else expect(box.y > view.height / 2, 'bar along the bottom').toBe(true);
  expect(problems, problems.join('\n')).toEqual([]);
});

// On a computer, Enter goes to the next phrase in a lesson.
test('the main button works: Enter moves a lesson on', async ({ page }, info) => {
  test.skip(info.project.name !== 'computer', 'keyboard keys are for computers');
  const problems = watch(page);
  await page.goto('/#/es/session');
  await expect(page.getByText(/1 of \d+/).first()).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/2 of \d+/).first()).toBeVisible();
  expect(problems, problems.join('\n')).toEqual([]);
});
