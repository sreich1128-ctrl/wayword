// Two smoke checks for the release path (planning/decisions/0001-branch-checks-preview-merge.md).
// "The app opens" and "The main button works". Each starts with an empty browser, like a new visitor.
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
