import { Button } from 'react-aria-components';
import type { LocalDate } from '../domain/localDate';
import { m } from '../paraglide/messages.js';
import { formatMonthYear, monthsOfYear } from './format';
import { toPlainDate } from '../domain/localDate';
import { Icon } from './icons';

interface HeaderProps {
  readonly start: LocalDate;
  /** Hides the week navigation, for the phone layout which has its own. */
  readonly showNavigation: boolean;
  readonly onMove: (days: number) => void;
  readonly onToday: () => void;
  readonly isDark: boolean;
  readonly onToggleTheme: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenShortcuts: () => void;
}

/** Wordmark, month, week navigation (FR-3) and the theme, help and settings buttons. */
export function Header(props: HeaderProps) {
  return (
    <header className="header">
      <h1 className="wordmark">{m.app_name()}</h1>
      {props.showNavigation && (
        <>
          {/* Every month of the year sits in the same spot, and only the
              current one is visible, so the label is always as wide as the
              longest month and the buttons after it never move. */}
          <p className="month" aria-hidden="true">
            {monthsOfYear(props.start).map((month) => (
              <span
                key={month}
                data-current={
                  toPlainDate(month).month === toPlainDate(props.start).month || undefined
                }
              >
                {formatMonthYear(month)}
              </span>
            ))}
          </p>
          <nav className="nav" aria-label={m.nav_label()}>
            <Button
              className="round-button"
              aria-label={m.nav_back_week()}
              onPress={() => props.onMove(-7)}
            >
              <Icon name="doubleLeft" />
            </Button>
            <Button
              className="round-button"
              aria-label={m.nav_back_day()}
              onPress={() => props.onMove(-1)}
            >
              <Icon name="chevronLeft" />
            </Button>
            <Button className="pill-button" onPress={props.onToday}>
              {m.nav_today()}
            </Button>
            <Button
              className="round-button"
              aria-label={m.nav_forward_day()}
              onPress={() => props.onMove(1)}
            >
              <Icon name="chevronRight" />
            </Button>
            <Button
              className="round-button"
              aria-label={m.nav_forward_week()}
              onPress={() => props.onMove(7)}
            >
              <Icon name="doubleRight" />
            </Button>
          </nav>
        </>
      )}
      <span className="spacer" />
      {props.showNavigation && (
        <Button
          className="round-button"
          aria-label={m.shortcuts_open()}
          onPress={props.onOpenShortcuts}
        >
          <Icon name="help" />
        </Button>
      )}
      <Button
        className="round-button"
        aria-label={m.settings_open()}
        onPress={props.onOpenSettings}
      >
        <Icon name="settings" />
      </Button>
      <Button
        className="round-button"
        aria-label={props.isDark ? m.theme_toggle_to_light() : m.theme_toggle_to_dark()}
        onPress={props.onToggleTheme}
      >
        <Icon name={props.isDark ? 'sun' : 'moon'} />
      </Button>
    </header>
  );
}
