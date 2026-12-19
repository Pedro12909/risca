import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadDays, loadLists, type Item, type ListColumn } from '../domain/columns';
import { addDays, dayRange, daysBetween, type LocalDate } from '../domain/localDate';
import type { Planner, RecurringScope } from '../domain/planner';
import {
  DEFAULT_SETTINGS,
  type SeriesRule,
  type SettingKey,
  type SettingValues,
  type TodoPlace,
} from '../domain/records';
import type { Repository } from '../domain/repository';
import { resolveSettings } from '../domain/settings';
import { m } from '../paraglide/messages.js';
import {
  AppContext,
  describe,
  type AppContextValue,
  type Cursor,
  type ScopeQuestion,
} from './context';
import { RepeatDialog, ScopeDialog, SettingsDialog, ShortcutsDialog } from './dialogs';
import { DragLayer } from './DragLayer';
import { formatRange } from './format';
import { Header } from './Header';
import { useMediaQuery, useToday, useWindowWidth } from './hooks';
import { useShortcuts } from './shortcuts';
import { placeKey } from './placeKey';
import { Toast, type ToastMessage } from './Toast';
import { UpdatePrompt } from './UpdatePrompt';
import { WideLayout } from './WideLayout';
import { PhoneLayout } from './PhoneLayout';

/** Shared while lists load, so hooks that depend on the lists stay stable. */
const NO_LISTS: readonly ListColumn[] = [];

/** Below this width the phone layout shows one day at a time (FR-60). */
const PHONE_WIDTH = 640;
/** Roughly the narrowest a day column can be before text gets cramped. */
const MIN_COLUMN_WIDTH = 190;

/**
 * The most days that fit: all 7 on wide screens, fewer on narrower ones
 * such as a phone in landscape (FR-62). The "Days shown" setting (FR-76)
 * picks how many of those to show.
 */
function daysThatFit(width: number): number {
  if (width >= 1024) return 7;
  return Math.max(2, Math.min(7, Math.floor((width - 40) / MIN_COLUMN_WIDTH)));
}

type OpenDialog =
  | {
      readonly kind: 'scope';
      readonly question: ScopeQuestion;
      readonly answer: (scope: RecurringScope | null) => void;
    }
  | { readonly kind: 'repeat'; readonly item: Item; readonly rule: SeriesRule | undefined }
  | { readonly kind: 'settings' }
  | { readonly kind: 'shortcuts' };

interface AppProps {
  readonly planner: Planner;
  readonly repository: Repository;
}

export function App({ planner, repository }: AppProps) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);

  const showError = useCallback((error: unknown) => {
    console.error(error);
    setToast({ text: m.action_failed(), undo: false, id: Date.now() });
  }, []);

  const today = useToday(planner, showError);
  const width = useWindowWidth();
  const isPhone = width < PHONE_WIDTH;
  const settings: SettingValues =
    useLiveQuery(() => repository.settings().then(resolveSettings), [repository]) ??
    DEFAULT_SETTINGS;
  const dayCount = isPhone ? 1 : Math.min(settings.daysShown, daysThatFit(width));

  // The left-most visible day (FR-2). By default it is yesterday, so today
  // is the second column; on a phone, which shows one day, it is today. It
  // follows today to a new day until the user navigates (`chosenStart`),
  // and the Today button or T goes back to following it.
  const defaultStart = isPhone ? today : addDays(today, -1);
  const [chosenStart, setStart] = useState<LocalDate | null>(null);
  const start = chosenStart ?? defaultStart;

  const days = useMemo(() => dayRange(start, dayCount), [start, dayCount]);
  const dayColumns = useLiveQuery(
    () => loadDays(repository, days, today),
    [repository, days, today],
  );
  const lists = useLiveQuery(() => loadLists(repository), [repository]) ?? NO_LISTS;

  // Theme (FR-70, NFR-43): "system" follows the device; otherwise data-theme wins.
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }, [settings.theme]);

  const announce = useCallback((text: string) => {
    // Clearing first makes screen readers repeat an identical message.
    setAnnouncement('');
    window.requestAnimationFrame(() => setAnnouncement(text));
  }, []);

  const perform = useCallback<AppContextValue['perform']>(
    async (description, command, options) => {
      try {
        await command();
        const text = describe(description);
        announce(text);
        if (options?.toast) setToast({ text, undo: true, id: Date.now() });
        return true;
      } catch (error) {
        showError(error);
        return false;
      }
    },
    [announce, showError],
  );

  const undo = useCallback(() => {
    planner.undo().then((done) => {
      const text = done ? m.undid({ what: describe(done) }) : m.nothing_to_undo();
      announce(text);
      setToast({ text, undo: false, id: Date.now() });
    }, showError);
  }, [planner, announce, showError]);

  const redo = useCallback(() => {
    planner.redo().then((done) => {
      const text = done ? m.redid({ what: describe(done) }) : m.nothing_to_redo();
      announce(text);
      setToast({ text, undo: false, id: Date.now() });
    }, showError);
  }, [planner, announce, showError]);

  const askScope = useCallback(
    (question: ScopeQuestion) =>
      new Promise<RecurringScope | null>((resolve) => {
        setDialog({
          kind: 'scope',
          question,
          answer: (scope) => {
            setDialog(null);
            resolve(scope);
          },
        });
      }),
    [],
  );

  const openRepeat = useCallback(
    (item: Item) => {
      const load =
        item.seriesId === undefined
          ? Promise.resolve(undefined)
          : repository.getSeries(item.seriesId);
      load.then((series) => setDialog({ kind: 'repeat', item, rule: series?.rule }), showError);
    },
    [repository, showError],
  );

  const saveRepeat = async (item: Item, rule: SeriesRule | null) => {
    setDialog(null);
    let scope: 'future' | 'all' = 'future';
    if (item.seriesId !== undefined && rule !== null) {
      const answer = await askScope('repeat');
      if (answer === null || answer === 'one') return;
      scope = answer;
    }
    await perform({ action: 'repeatTodo', text: item.text }, () =>
      planner.setRepeat(item.ref, rule, scope),
    );
  };

  const changeSetting = <K extends SettingKey>(key: K, value: SettingValues[K]) => {
    planner.setSetting(key, value).catch(showError);
  };

  const moveWindow = useCallback(
    (step: number) => {
      const next = addDays(start, step);
      setStart(next);
      announce(m.nav_showing({ range: formatRange(next, addDays(next, dayCount - 1)) }));
    },
    [start, dayCount, announce],
  );

  const goToToday = useCallback(() => {
    setStart(null);
    announce(
      m.nav_showing({
        range: formatRange(defaultStart, addDays(defaultStart, dayCount - 1)),
      }),
    );
  }, [defaultStart, dayCount, announce]);

  const addToToday = useCallback(() => {
    const offset = daysBetween(start, today);
    if (offset < 0 || offset >= dayCount) setStart(null);
    setCursor({ column: placeKey({ kind: 'day', date: today }), item: null });
  }, [start, today, dayCount]);

  const moveCursorToColumn = useCallback(
    (place: TodoPlace, step: 1 | -1) => {
      if (place.kind === 'day') {
        const date = addDays(place.date, step);
        // Bring the day into view if it is just outside the window.
        const offset = daysBetween(start, date);
        if (offset < 0) setStart(date);
        else if (offset >= dayCount) setStart(addDays(date, 1 - dayCount));
        setCursor({ column: placeKey({ kind: 'day', date }), item: null });
        return;
      }
      const index = lists.findIndex((column) => column.list.id === place.listId);
      const next = lists[index + step];
      setCursor(
        next === undefined
          ? null
          : { column: placeKey({ kind: 'list', listId: next.list.id }), item: null },
      );
    },
    [start, dayCount, lists],
  );

  useShortcuts({
    enabled: dialog === null,
    onNewTodo: addToToday,
    onMove: moveWindow,
    onToday: goToToday,
    onUndo: undo,
    onRedo: redo,
    onHelp: () => setDialog({ kind: 'shortcuts' }),
  });

  const context: AppContextValue = {
    planner,
    repository,
    today,
    settings,
    lists,
    perform,
    undo,
    redo,
    askScope,
    openRepeat,
    cursor,
    setCursor,
    moveCursorToColumn,
  };

  return (
    <AppContext value={context}>
      <div className="app" style={{ '--days': dayCount }}>
        <Header
          start={start}
          showNavigation={!isPhone}
          onMove={moveWindow}
          onToday={goToToday}
          isDark={isDark}
          onToggleTheme={() => changeSetting('theme', isDark ? 'light' : 'dark')}
          onOpenSettings={() => setDialog({ kind: 'settings' })}
          onOpenShortcuts={() => setDialog({ kind: 'shortcuts' })}
        />
        <DragLayer onEdge={moveWindow}>
          {isPhone ? (
            <PhoneLayout date={start} column={dayColumns?.[0]} lists={lists} onMove={moveWindow} />
          ) : (
            <WideLayout
              days={dayColumns ?? days.map((date) => ({ date, items: [] }))}
              lists={lists}
            />
          )}
        </DragLayer>
      </div>

      {dialog?.kind === 'scope' && (
        <ScopeDialog question={dialog.question} onAnswer={dialog.answer} />
      )}
      {dialog?.kind === 'repeat' && (
        <RepeatDialog
          item={dialog.item}
          rule={dialog.rule}
          onSave={(rule) => void saveRepeat(dialog.item, rule)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'settings' && (
        <SettingsDialog
          settings={settings}
          onChange={changeSetting}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}

      <Toast message={toast} onUndo={undo} onDismiss={() => setToast(null)} />
      <UpdatePrompt />
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
    </AppContext>
  );
}
