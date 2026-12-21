import { expect, type Locator, type Page } from '@playwright/test';

/** Wednesday 16 December 2026, 10:00 local time. */
export const WEDNESDAY = new Date('2026-12-16T10:00:00');

/** Opens the app with the clock fixed at `now`. */
export async function openApp(page: Page, now: Date = WEDNESDAY): Promise<void> {
  await page.clock.setFixedTime(now);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'risca' })).toBeVisible();
}

/** A day column or list, by its accessible name, e.g. /Today/ or /Friday/. */
export function column(page: Page, name: string | RegExp): Locator {
  return page.getByRole('region', { name });
}

/** Types a todo into a column with its "+ Add" button. */
export async function addTodo(
  page: Page,
  columnName: string | RegExp,
  text: string,
): Promise<void> {
  await column(page, columnName)
    .getByRole('button', { name: /^Add a todo to/ })
    .click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}

/** The todo texts shown in a column, in order. */
export async function todoTexts(page: Page, columnName: string | RegExp): Promise<string[]> {
  return column(page, columnName).locator('.todo-label').allInnerTexts();
}

/** Waits until a column shows exactly these todos; the view updates just after each change. */
export async function expectTodos(page: Page, columnName: string | RegExp, texts: string[]) {
  await expect.poll(() => todoTexts(page, columnName)).toEqual(texts);
}

/** Picks a radio button by clicking its label (React Aria's real input is visually hidden). */
export async function chooseRadio(page: Page, name: string): Promise<void> {
  await page.locator('label', { has: page.getByRole('radio', { name, exact: true }) }).click();
}

/** Clicks a todo's checkbox (React Aria's real input is visually hidden). */
export async function toggleDone(page: Page, text: string): Promise<void> {
  const checkbox = page.getByRole('checkbox', { name: `Done: ${text}` });
  const wasChecked = await checkbox.isChecked();
  await page.locator('label', { has: checkbox }).click();
  await expect(checkbox).toBeChecked({ checked: !wasChecked });
}

/** Opens a todo's actions with a right-click and picks an item, with an optional submenu item. */
export async function todoMenu(page: Page, text: string, item: string, subitem?: string) {
  await page.getByRole('button', { name: text, exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: item, exact: true }).click();
  if (subitem !== undefined) {
    await page.getByRole('menuitem', { name: subitem, exact: true }).click();
  }
}
