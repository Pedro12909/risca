import { expect, test, type Locator } from '@playwright/test';
import { expectTodos, openApp } from './helpers';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** A saved todo's row (not the copy shown while it saves), by its text. */
function savedRow(page: Page, text: string): Locator {
  return page.locator('.todo', { has: page.getByRole('checkbox', { name: `Done: ${text}` }) });
}

/** Swipes a row sideways with touch pointer events (FR-43). */
async function swipe(row: Locator, distance: number) {
  const box = await row.boundingBox();
  if (box === null) throw new Error('No row to swipe');
  const y = box.y + box.height / 2;
  const startX = box.x + box.width / 2;
  const touch = { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true };
  await row.dispatchEvent('pointerdown', { ...touch, clientX: startX, clientY: y });
  for (let step = 1; step <= 10; step++) {
    await row.dispatchEvent('pointermove', {
      ...touch,
      clientX: startX + (distance * step) / 10,
      clientY: y,
    });
  }
  await row.dispatchEvent('pointerup', { ...touch, clientX: startX + distance, clientY: y });
}

/** Adds a todo to the day shown; on a phone the day is the page, not a region. */
async function addTodo(page: Page, text: string) {
  await page.getByRole('button', { name: /^Add a todo to/ }).click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}

/** The todo texts on the page. */
async function expectShown(page: Page, texts: string[]) {
  await expect.poll(() => page.locator('.todo-label').allInnerTexts()).toEqual(texts);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('shows one day with previous and next buttons (FR-60)', async ({ page }) => {
  await expect(page.getByRole('heading', { name: /^Today, Wednesday/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.getByRole('heading', { name: 'Thursday, 17 December 2026' })).toBeVisible();
});

test('swipes a todo right to complete it and left to push it to tomorrow (FR-43)', async ({
  page,
}) => {
  await addTodo(page, 'Swipe to finish');
  await addTodo(page, 'Swipe to tomorrow');

  await swipe(savedRow(page, 'Swipe to finish'), 300);
  await expect(page.getByRole('checkbox', { name: 'Done: Swipe to finish' })).toBeChecked();

  await swipe(savedRow(page, 'Swipe to tomorrow'), -300);
  await expectShown(page, ['Swipe to finish']);
  await page.getByRole('button', { name: 'Next day' }).click();
  await expectShown(page, ['Swipe to tomorrow']);
});

test('a short swipe does nothing', async ({ page }) => {
  await addTodo(page, 'Barely moved');
  await swipe(savedRow(page, 'Barely moved'), 60);
  await expect(page.getByRole('checkbox', { name: 'Done: Barely moved' })).not.toBeChecked();
});

test('lists live on their own tab (FR-61)', async ({ page }) => {
  await page.getByRole('button', { name: 'Lists' }).click();
  await expect(page.getByRole('button', { name: 'Groceries' })).toBeVisible();
  await page.getByRole('button', { name: 'Groceries' }).click();
  await page.getByRole('button', { name: 'Add a todo to Groceries' }).click();
  await page.keyboard.type('Eggs');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expectTodos(page, 'Groceries', ['Eggs']);
});
