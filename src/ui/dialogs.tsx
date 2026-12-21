import { useState } from 'react';
import {
  Button,
  Dialog,
  Heading,
  Label,
  Modal,
  ModalOverlay,
  Radio,
  RadioGroup,
  ToggleButton,
} from 'react-aria-components';
import type { Item } from '../domain/columns';
import { toPlainDate, type LocalDate } from '../domain/localDate';
import type { RecurringScope } from '../domain/planner';
import type { SeriesRule, SettingKey, SettingValues, Weekday } from '../domain/records';
import { SETTING_OPTIONS } from '../domain/settings';
import { m } from '../paraglide/messages.js';
import type { ScopeQuestion } from './context';
import { weekdayName } from './format';

interface ModalFrameProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

/** A modal dialog with a title; Escape and clicking outside close it. */
function ModalFrame({ title, onClose, children }: ModalFrameProps) {
  return (
    <ModalOverlay
      className="modal-overlay"
      isOpen
      isDismissable
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal className="modal">
        <Dialog className="dialog">
          <Heading slot="title">{title}</Heading>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function Choice({ value, children }: { readonly value: string; readonly children: string }) {
  return (
    <Radio className="radio" value={value}>
      <span className="dot" aria-hidden="true" />
      {children}
    </Radio>
  );
}

// Scope ---------------------------------------------------------------------

const SCOPE_TITLES: Record<ScopeQuestion, () => string> = {
  edit: m.scope_title_edit,
  delete: m.scope_title_delete,
  repeat: m.scope_title_repeat,
};

/** "This one / This and future ones / All" for a repeating todo (FR-35). */
export function ScopeDialog({
  question,
  onAnswer,
}: {
  readonly question: ScopeQuestion;
  readonly onAnswer: (scope: RecurringScope | null) => void;
}) {
  // Changing how a todo repeats only makes sense from one occurrence on.
  const scopes: RecurringScope[] =
    question === 'repeat' ? ['future', 'all'] : ['one', 'future', 'all'];
  const labels: Record<RecurringScope, string> = {
    one: m.scope_one(),
    future: m.scope_future(),
    all: m.scope_all(),
  };
  return (
    <ModalFrame title={SCOPE_TITLES[question]()} onClose={() => onAnswer(null)}>
      <p>{m.scope_question()}</p>
      <div className="choice-list">
        {scopes.map((scope, index) => (
          <Button
            key={scope}
            className="text-button"
            data-primary={index === 0 || undefined}
            // The first choice gets focus so Enter picks the most common answer.
            autoFocus={index === 0}
            onPress={() => onAnswer(scope)}
          >
            {labels[scope]}
          </Button>
        ))}
        <Button className="text-button" onPress={() => onAnswer(null)}>
          {m.cancel()}
        </Button>
      </div>
    </ModalFrame>
  );
}

// Repeat --------------------------------------------------------------------

type RepeatChoice = 'none' | SeriesRule['freq'];

const REPEAT_CHOICES: readonly RepeatChoice[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Picks how a todo repeats (FR-30): daily, weekdays, weekly on days, monthly on a date. */
export function RepeatDialog({
  item,
  rule,
  onSave,
  onClose,
}: {
  readonly item: Item;
  /** The current rule, if it repeats already. */
  readonly rule: SeriesRule | undefined;
  readonly onSave: (rule: SeriesRule | null) => void;
  readonly onClose: () => void;
}) {
  const date: LocalDate | undefined =
    item.occurrenceDate ?? (item.place.kind === 'day' ? item.place.date : undefined);
  const plain = date === undefined ? undefined : toPlainDate(date);
  const [choice, setChoice] = useState<RepeatChoice>(rule?.freq ?? 'none');
  const [days, setDays] = useState<readonly Weekday[]>(
    rule?.freq === 'weekly' ? rule.byWeekday : WEEKDAYS.filter((day) => day === plain?.dayOfWeek),
  );
  const monthDay = rule?.freq === 'monthly' ? rule.byMonthDay : (plain?.day ?? 1);

  const toRule = (): SeriesRule | null => {
    switch (choice) {
      case 'none':
        return null;
      case 'daily':
      case 'weekdays':
        return { freq: choice };
      case 'weekly':
        return { freq: 'weekly', byWeekday: days.toSorted((a, b) => a - b) };
      case 'monthly':
        return { freq: 'monthly', byMonthDay: monthDay };
    }
  };

  const canSave = choice !== 'weekly' || days.length > 0;

  return (
    <ModalFrame title={m.repeat_title()} onClose={onClose}>
      {item.place.kind === 'list' ? (
        <p className="note">{m.repeat_lists_note()}</p>
      ) : (
        <RadioGroup
          className="radio-group"
          aria-label={m.repeat_title()}
          value={choice}
          onChange={(value) =>
            setChoice(REPEAT_CHOICES.find((option) => option === value) ?? 'none')
          }
        >
          <Choice value="none">{m.repeat_none()}</Choice>
          <Choice value="daily">{m.repeat_daily()}</Choice>
          <Choice value="weekdays">{m.repeat_weekdays()}</Choice>
          <Choice value="weekly">{m.repeat_weekly()}</Choice>
          {choice === 'weekly' && (
            <div className="weekday-picks" role="group" aria-label={m.repeat_weekdays_label()}>
              {WEEKDAYS.map((day) => (
                <ToggleButton
                  key={day}
                  className="weekday-pick"
                  aria-label={weekdayName(day, 'long')}
                  isSelected={days.includes(day)}
                  onChange={(selected) =>
                    setDays(selected ? [...days, day] : days.filter((other) => other !== day))
                  }
                >
                  {weekdayName(day)}
                </ToggleButton>
              ))}
            </div>
          )}
          <Choice value="monthly">{m.repeat_monthly({ day: monthDay })}</Choice>
        </RadioGroup>
      )}
      <div className="dialog-actions">
        <Button className="text-button" onPress={onClose}>
          {m.cancel()}
        </Button>
        {item.place.kind === 'day' && (
          <Button
            className="text-button"
            data-primary
            isDisabled={!canSave}
            onPress={() => onSave(toRule())}
          >
            {m.save()}
          </Button>
        )}
      </div>
    </ModalFrame>
  );
}

// Settings ------------------------------------------------------------------

/** A number in the locale's digits, for the "Days shown" choices. */
const count = (n: number) => () => new Intl.NumberFormat().format(n);

const SETTING_LABELS: {
  readonly [K in SettingKey]: {
    title: () => string;
    options: Record<SettingValues[K], () => string>;
  };
} = {
  theme: {
    title: m.settings_theme,
    options: { system: m.theme_system, light: m.theme_light, dark: m.theme_dark },
  },
  daysShown: {
    title: m.settings_days_shown,
    options: {
      1: count(1),
      2: count(2),
      3: count(3),
      4: count(4),
      5: count(5),
      6: count(6),
      7: count(7),
    },
  },
  rolloverPosition: {
    title: m.settings_rollover,
    options: { top: m.rollover_top, bottom: m.rollover_bottom },
  },
  completedPosition: {
    title: m.settings_completed,
    options: { stay: m.completed_stay, sink: m.completed_sink },
  },
  missedRecurring: {
    title: m.settings_missed,
    options: { rollOver: m.missed_roll_over, skip: m.missed_skip },
  },
  monthEnd: {
    title: m.settings_month_end,
    options: { lastDay: m.month_end_last_day, firstOfNext: m.month_end_first_of_next },
  },
};

const SETTING_ORDER: readonly SettingKey[] = [
  'theme',
  'daysShown',
  'rolloverPosition',
  'completedPosition',
  'missedRecurring',
  'monthEnd',
];

function SettingGroup<K extends SettingKey>({
  settingKey,
  value,
  onChange,
}: {
  readonly settingKey: K;
  readonly value: SettingValues[K];
  readonly onChange: (key: K, value: SettingValues[K]) => void;
}) {
  const labels = SETTING_LABELS[settingKey];
  const options: readonly SettingValues[K][] = SETTING_OPTIONS[settingKey];
  return (
    <RadioGroup
      className="radio-group"
      // Short numeric choices (days shown) sit in one row.
      data-inline={options.every((option) => typeof option === 'number') || undefined}
      // Radio values are strings; setting values may be numbers.
      value={String(value)}
      onChange={(next) => {
        const picked = options.find((option) => String(option) === next);
        if (picked !== undefined) onChange(settingKey, picked);
      }}
    >
      <Label className="group-label">{labels.title()}</Label>
      {options.map((option) => (
        <Choice key={String(option)} value={String(option)}>
          {labels.options[option]()}
        </Choice>
      ))}
    </RadioGroup>
  );
}

/** Settings (FR-70 to FR-75). Changes save at once. */
export function SettingsDialog({
  settings,
  onChange,
  onClose,
}: {
  readonly settings: SettingValues;
  readonly onChange: <K extends SettingKey>(key: K, value: SettingValues[K]) => void;
  readonly onClose: () => void;
}) {
  return (
    <ModalFrame title={m.settings_title()} onClose={onClose}>
      {SETTING_ORDER.map((key) => (
        <SettingGroup key={key} settingKey={key} value={settings[key]} onChange={onChange} />
      ))}
      <div className="dialog-actions">
        <Button className="text-button" data-primary onPress={onClose}>
          {m.close()}
        </Button>
      </div>
    </ModalFrame>
  );
}

// Shortcuts -----------------------------------------------------------------

/** The keyboard shortcut help, opened with "?" (Keyboard shortcuts in the spec). */
export function ShortcutsDialog({ onClose }: { readonly onClose: () => void }) {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl';
  const rows: [string, string][] = [
    ['Space', m.shortcut_new()],
    ['← →', m.shortcut_day()],
    ['Shift + ← →', m.shortcut_week()],
    ['T', m.shortcut_today()],
    [`${mod} + Z`, m.shortcut_undo()],
    [`${mod} + Shift + Z`, m.shortcut_redo()],
    [m.shortcut_actions_keys(), m.shortcut_actions()],
    ['?', m.shortcut_help()],
  ];
  return (
    <ModalFrame title={m.shortcuts_title()} onClose={onClose}>
      <dl className="shortcuts">
        {rows.map(([keys, action]) => (
          <div key={keys} style={{ display: 'contents' }}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <p className="note">{m.shortcuts_note()}</p>
      <div className="dialog-actions">
        <Button className="text-button" data-primary onPress={onClose}>
          {m.close()}
        </Button>
      </div>
    </ModalFrame>
  );
}
