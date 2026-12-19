import { expect, test } from '@playwright/test';
import {
  addTodo,
  chooseRadio,
  column,
  expectTodos,
  openApp,
  todoMenu,
  toggleDone,
  WEDNESDAY,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('shows 5 days from yesterday, navigation and default lists (FR-1, FR-2, FR-22)', async ({
  page,
}) => {
  const days = page.getByRole('main', { name: 'Week' }).getByRole('region');
  await expect(days).toHaveCount(5);
  // Yesterday is the left-most column, today the second (FR-2).
  await expect(days.first()).toHaveAccessibleName('Tuesday, 15 December 2026');
  await expect(days.nth(1)).toHaveAccessibleName('Today, Wednesday, 16 December 2026');
  await expect(days.last()).toHaveAccessibleName('Saturday, 19 December 2026');
  for (const list of ['Someday', 'Groceries', 'Wishlist']) {
    await expect(page.getByRole('heading', { name: list })).toBeVisible();
  }

  await page.getByRole('button', { name: 'Forward 7 days' }).click();
  await expect(days.first()).toHaveAccessibleName('Tuesday, 22 December 2026');
  await page.getByRole('button', { name: 'Back 1 day' }).click();
  await expect(days.first()).toHaveAccessibleName('Monday, 21 December 2026');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(days.first()).toHaveAccessibleName('Tuesday, 15 December 2026');
});

test('adds, edits, completes and deletes a todo, and keeps it after a reload (FR-12 to FR-15, FR-80)', async ({
  page,
}) => {
  await addTodo(page, /^Today/, 'Buy milk');
  await addTodo(page, /^Today/, 'Call mum');
  await expectTodos(page, /^Today/, ['Buy milk', 'Call mum']);

  await page.getByRole('button', { name: 'Buy milk', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Buy oat milk');
  await page.keyboard.press('Enter');
  await toggleDone(page, 'Buy oat milk');
  await expect(page.getByRole('checkbox', { name: 'Done: Buy oat milk' })).toBeChecked();

  await page.reload();
  await expectTodos(page, /^Today/, ['Buy oat milk', 'Call mum']);
  await expect(page.getByRole('checkbox', { name: 'Done: Buy oat milk' })).toBeChecked();

  await todoMenu(page, 'Call mum', 'Delete');
  await expectTodos(page, /^Today/, ['Buy oat milk']);
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expectTodos(page, /^Today/, ['Buy oat milk', 'Call mum']);
});

test('the first empty row starts a todo; the rows below it do nothing (FR-12)', async ({
  page,
}) => {
  const friday = column(page, /Friday/);
  await friday.locator('.empty-row').nth(5).click();
  await expect(page.getByRole('textbox')).toHaveCount(0);

  await friday.locator('.empty-row').first().click();
  await page.keyboard.type('From the first empty row');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expectTodos(page, /Friday/, ['From the first empty row']);
});

test('cursors: grab on a todo, text on the next row, arrow below', async ({ page }) => {
  await addTodo(page, /^Today/, 'Grab me');
  const today = column(page, /^Today/);
  const cursorOf = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element) => getComputedStyle(element).cursor);
  expect(await cursorOf(today.getByRole('button', { name: 'Grab me', exact: true }))).toBe('grab');
  expect(await cursorOf(today.locator('.empty-row').first())).toBe('text');
  expect(await cursorOf(today.locator('.empty-row').nth(3))).toBe('default');
});

test('Enter moves down a row and Tab moves to the next day', async ({ page }) => {
  await addTodo(page, /^Today/, 'Alpha');
  await addTodo(page, /^Today/, 'Bravo');

  // Editing Alpha, Enter goes into Bravo, then to a new row after it.
  await page.getByRole('button', { name: 'Alpha', exact: true }).click();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Todo text' })).toHaveValue('Bravo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: /^Add a todo to Today/ })).toBeFocused();

  // Tab saves and moves to the next day; Shift+Tab comes back.
  await page.keyboard.type('Charlie');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: /^Add a todo to Thursday/ })).toBeFocused();
  await page.keyboard.type('Delta');
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('textbox', { name: /^Add a todo to Today/ })).toBeFocused();
  await page.keyboard.press('Escape');

  await expectTodos(page, /^Today/, ['Alpha', 'Bravo', 'Charlie']);
  await expectTodos(page, /Thursday/, ['Delta']);
});

test('Enter shows the saved text at once, without a blink', async ({ page }) => {
  const labels = column(page, /^Today/).locator('.todo-label');
  await column(page, /^Today/)
    .getByRole('button', { name: /^Add a todo to/ })
    .click();
  await page.keyboard.type('Instant');
  await page.keyboard.press('Enter');
  // Read straight away, not polled: the row must already be there.
  expect(await labels.allInnerTexts()).toEqual(['Instant']);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Instant', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Changed');
  await page.keyboard.press('Enter');
  expect(await labels.allInnerTexts()).toEqual(['Changed']);
  await expectTodos(page, /^Today/, ['Changed']);
});

test('Tab from the last visible day moves the window', async ({ page }) => {
  await column(page, /Saturday, 19 December/)
    .getByRole('button', { name: /^Add a todo to/ })
    .click();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('textbox', { name: /^Add a todo to Sunday, 20 December/ }),
  ).toBeFocused();
});

test('focus never draws a box', async ({ page }) => {
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => {
    const focused = document.activeElement;
    return focused === null ? 'none' : getComputedStyle(focused).outlineStyle;
  });
  expect(outline).toBe('none');
});

test('limits a todo to 140 characters and shows a counter near the limit (FR-10)', async ({
  page,
}) => {
  await column(page, /^Today/)
    .getByRole('button', { name: /^Add a todo to/ })
    .click();
  await page.keyboard.type('x'.repeat(125));
  await expect(page.getByText('125 of 140 characters')).toBeVisible();
  await page.keyboard.type('y'.repeat(30));
  await expect(page.getByText('140 of 140 characters')).toBeVisible();
});

test('moves todos with the Move to menu and Move up (FR-42, NFR-31)', async ({ page }) => {
  await addTodo(page, /^Today/, 'Alpha');
  await addTodo(page, /^Today/, 'Bravo');

  await todoMenu(page, 'Bravo', 'Move up');
  await expectTodos(page, /^Today/, ['Bravo', 'Alpha']);

  await todoMenu(page, 'Alpha', 'Move to', 'Tomorrow');
  await expectTodos(page, /Thursday, 17 December/, ['Alpha']);

  await todoMenu(page, 'Bravo', 'Move to', 'Groceries');
  await expectTodos(page, 'Groceries', ['Bravo']);

  await todoMenu(page, 'Alpha', 'Move to', 'Next week');
  await page.getByRole('button', { name: 'Forward 1 day' }).click();
  await page.getByRole('button', { name: 'Forward 1 day' }).click();
  await expectTodos(page, /Monday, 21 December/, ['Alpha']);
});

test('drags a todo to another day (FR-40)', async ({ page }) => {
  await addTodo(page, /^Today/, 'Drag me');
  const source = await page.getByRole('button', { name: 'Drag me', exact: true }).boundingBox();
  const target = await column(page, /Friday, 18 December/).boundingBox();
  if (source === null || target === null) throw new Error('Nothing to drag');

  await page.mouse.move(source.x + 10, source.y + 10);
  await page.mouse.down();
  await page.mouse.move(source.x + 30, source.y + 20, { steps: 5 });
  await page.mouse.move(target.x + 40, target.y + 80, { steps: 10 });
  await page.mouse.up();

  await expectTodos(page, /Friday, 18 December/, ['Drag me']);
});

test('a quick drag lands in the column under the pointer at the drop', async ({ page }) => {
  await addTodo(page, /^Today/, 'Quick');
  const source = await page.getByRole('button', { name: 'Quick', exact: true }).boundingBox();
  const target = await column(page, /Saturday, 19 December/).boundingBox();
  if (source === null || target === null) throw new Error('Nothing to drag');
  await page.mouse.move(source.x + 10, source.y + 10);
  await page.mouse.down();
  await page.mouse.move(source.x + 30, source.y + 20, { steps: 3 });
  // Few steps, ending just inside the column: the last move is what counts.
  await page.mouse.move(target.x + 30, target.y + 80, { steps: 3 });
  await page.mouse.up();
  await expectTodos(page, /Saturday, 19 December/, ['Quick']);
});

test('keyboard shortcuts: Space adds to today, arrows move the window, Ctrl+Z undoes (FR-3, FR-50)', async ({
  page,
}) => {
  await page.keyboard.press('Space');
  await page.keyboard.type('From the keyboard');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expectTodos(page, /^Today/, ['From the keyboard']);

  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ControlOrMeta+Z');
  await expectTodos(page, /^Today/, []);
  await page.keyboard.press('ControlOrMeta+Shift+Z');
  await expectTodos(page, /^Today/, ['From the keyboard']);

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(column(page, /^Today/)).toHaveCount(0);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(column(page, 'Thursday, 10 December 2026')).toBeVisible();
  await page.keyboard.press('t');
  await expect(column(page, /^Today/)).toBeVisible();

  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
});

test('rolls undone todos over to today on the next day (FR-16)', async ({ page }) => {
  await addTodo(page, /^Today/, 'Unfinished');
  await addTodo(page, /^Today/, 'Finished');
  await toggleDone(page, 'Finished');

  await page.clock.setFixedTime(new Date(WEDNESDAY.getTime() + 24 * 60 * 60 * 1000));
  await page.reload();

  await expectTodos(page, /^Today, Thursday/, ['Unfinished']);
  await page.getByRole('button', { name: 'Back 1 day' }).click();
  await expectTodos(page, /Wednesday, 16 December/, ['Finished']);
});

test('makes a todo repeat every day (FR-30, FR-31)', async ({ page }) => {
  await addTodo(page, /^Today/, 'Stretch');
  await todoMenu(page, 'Stretch', 'Repeat…');
  await chooseRadio(page, 'Every day');
  await page.getByRole('button', { name: 'Save' }).click();

  for (const day of [/^Today/, /Thursday/, /Saturday/]) {
    await expectTodos(page, day, ['Stretch']);
    await expect(column(page, day).locator('.repeat-mark')).toHaveCount(1);
  }

  // Deleting one occurrence asks which ones (FR-35).
  await page
    .getByRole('button', { name: /^Stretch/ })
    .nth(1)
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'This one' }).click();
  await expectTodos(page, /Thursday/, []);
  await expectTodos(page, /Friday/, ['Stretch']);
});

test('lists: add, rename and delete with undo (FR-23, FR-24)', async ({ page }) => {
  await page.getByRole('button', { name: '+ New list' }).click();
  await expect(page.getByRole('textbox', { name: 'List name' })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Books');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Books' })).toBeVisible();

  await addTodo(page, 'Books', 'Dune');
  await page.getByRole('button', { name: 'Actions for list Books' }).click();
  await page.getByRole('menuitem', { name: 'Delete list' }).click();
  await expect(page.getByRole('heading', { name: 'Books' })).toHaveCount(0);
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expectTodos(page, 'Books', ['Dune']);
});

test('lists move with their menu, not by dragging (FR-24)', async ({ page }) => {
  const names = () => page.locator('.list-name').allInnerTexts();
  const header = await page.locator('.list-header', { hasText: 'Someday' }).boundingBox();
  const target = await page.locator('.list-header', { hasText: 'Wishlist' }).boundingBox();
  if (header === null || target === null) throw new Error('No lists');
  await page.mouse.move(header.x + 20, header.y + 10);
  await page.mouse.down();
  await page.mouse.move(target.x + 40, target.y + 10, { steps: 10 });
  await expect(page.locator('.drag-overlay')).toHaveCount(0);
  await page.mouse.up();
  expect(await names()).toEqual(['Someday', 'Groceries', 'Wishlist']);

  await page.getByRole('button', { name: 'Actions for list Someday' }).click();
  await page.getByRole('menuitem', { name: 'Move right' }).click();
  await expect.poll(names).toEqual(['Groceries', 'Someday', 'Wishlist']);
});

test('a todo has no visible menu button; its actions open from the keyboard too', async ({
  page,
}) => {
  await addTodo(page, /^Today/, 'Quiet row');
  await expect(page.getByRole('button', { name: 'Actions for Quiet row' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quiet row', exact: true }).focus();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('the number of days shown is a setting (FR-76)', async ({ page }) => {
  const days = page.getByRole('main', { name: 'Week' }).getByRole('region');
  await page.getByRole('button', { name: 'Settings' }).click();
  await chooseRadio(page, '7');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(days).toHaveCount(7);
  await expect(days.last()).toHaveAccessibleName('Monday, 21 December 2026');

  await page.reload();
  await expect(days).toHaveCount(7);
});

test('settings: dark theme and sinking done todos (FR-70, FR-72)', async ({ page }) => {
  await addTodo(page, /^Today/, 'First');
  await addTodo(page, /^Today/, 'Second');
  await toggleDone(page, 'First');

  await page.getByRole('button', { name: 'Settings' }).click();
  await chooseRadio(page, 'Dark');
  await chooseRadio(page, 'Sink to the bottom');
  await page.getByRole('button', { name: 'Close' }).click();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectTodos(page, /^Today/, ['Second', 'First']);
});
