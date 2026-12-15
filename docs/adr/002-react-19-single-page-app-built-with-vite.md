# ADR-002: React 19 single-page app built with Vite

**Status:** Accepted. The author asked for something modern that goes cross-platform easily. **Decision:** React 19 with TypeScript, built by Vite as a static single-page app (no server rendering), wrapped with Capacitor and Tauri later (ADR-008).

| Option | For | Against |
| --- | --- | --- |
| **React 19 + Vite (chosen)** | Widest cross-platform reach: wraps in Capacitor and Tauri, and React Native stays open if a fully native phone UI is ever wanted; largest ecosystem, including dnd-kit for accessible drag and drop and React Aria for accessible menus and dialogs | Larger runtime than Svelte; needs care (memoization, virtualized lists) to stay smooth with long histories |
| Svelte 5 + Vite | Smallest bundle, least boilerplate | Smaller ecosystem; no route to a native-widget UI |
| SolidJS | Fastest updates, React-like syntax | Smallest community of the options |
| Expo (React Native + react-native-web) | One codebase that produces truly native phone apps | The web becomes second-class: weaker keyboard, focus and text behaviour on desktop, which is v1's main platform |
| Flutter | One codebase everywhere | Canvas rendering on the web hurts text, accessibility and bundle size; poor fit for a text-first app |

**Consequences:** state lives in the domain layer and Dexie live queries (`useLiveQuery`), so no global state library is needed. Drag and drop uses dnd-kit, which has keyboard support, always alongside the "move to..." menu the spec requires. Because the domain and storage layers are framework-free, a later React Native UI could reuse them unchanged.
