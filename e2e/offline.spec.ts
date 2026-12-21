import { expect, test } from '@playwright/test';
import { addTodo, expectTodos, openApp } from './helpers';

// After the first visit, the app opens with no network (NFR-2, ADR-009).
// Playwright's service worker support is reliable in Chromium only.
test.skip(({ browserName }) => browserName !== 'chromium', 'Service workers: Chromium only');

test('opens and keeps working offline after the first visit', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first load is not yet controlled by the service worker; this one is.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'risca' })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'risca' })).toBeVisible();
  await addTodo(page, /^Today/, 'Written offline');
  await expectTodos(page, /^Today/, ['Written offline']);
});
