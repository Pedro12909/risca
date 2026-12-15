# ADR-011: Dates, language and styling

**Status:** Accepted. **Decision:** smallest set of libraries that meets the i18n and accessibility rules.

| Concern | Chosen | Alternatives and why not |
| --- | --- | --- |
| Dates and time zones | Temporal API, with `temporal-polyfill` until Safari ships it | date-fns or Day.js: workable, but Temporal's `PlainDate` is exactly "a calendar day" |
| Formatting | `Intl.DateTimeFormat`, `Intl.Locale` week info | Hard-coded formats break "dates follow locale" |
| UI text | Paraglide JS (compiled, type-safe messages) | react-i18next: popular, but a larger runtime |
| Styling | Plain CSS with custom properties for the "Margin" theme, light and dark | Tailwind: fast, but the design is small and bespoke |
| Font | Figtree, self-hosted with the app (no Google Fonts request) | Hosted fonts leak visits to a third party |

**Consequences:** Temporal shipped in Chrome and Edge 144 and Firefox 139, but not in Safari ([web features explorer](https://web-platform-dx.github.io/web-features-explorer/features/temporal)), so the polyfill stays until both supported Safari versions have it. The week still starts on Monday as the spec says, whatever the locale's default.
