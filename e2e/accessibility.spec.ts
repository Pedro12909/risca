import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addTodo, openApp, toggleDone } from './helpers';

// WCAG 2.2 AA checks with axe-core (NFR-30, ADR-010). Manual screen-reader
// passes are still needed; axe finds only what can be checked automatically.

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await addTodo(page, /^Today/, 'Buy milk');
  await addTodo(page, /^Today/, 'Done already');
  await toggleDone(page, 'Done already');
});

test('the week has no violations in the light theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await expectNoViolations(page);
});

test('the week has no violations in the dark theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectNoViolations(page);
});

test('an open todo menu has no violations', async ({ page }) => {
  await page.getByRole('button', { name: 'Buy milk', exact: true }).click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await expectNoViolations(page);
});

test('the settings dialog has no violations', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoViolations(page);
});

test('the phone layout has no violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoViolations(page);
});
