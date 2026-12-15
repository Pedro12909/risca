# ADR-008: Native apps by wrapping the web app

**Status:** Accepted for the later native phase. **Decision:** ship iOS and Android with Capacitor and desktop with Tauri 2, both loading the same built web app. Until then, the installable web app is the desktop and mobile app.

| Option | For | Against |
| --- | --- | --- |
| **Capacitor (mobile) + Tauri 2 (desktop) (chosen)** | Same codebase and tests; native shells add store presence, notifications later, native SQLite and haptics | Web-view feel on gestures needs tuning; two shell tools to learn |
| Installable web app only | Zero extra work | No App Store presence; iOS storage eviction risk remains |
| React Native / Expo | Truly native widgets | Rewrite of the UI in native primitives; the desktop web app becomes second-class. Stays open as a later option because the domain layer is shared |
| Flutter | One codebase, smooth gestures | Weak web output (ADR-002); Dart rewrite |
| Electron (desktop) | Mature | 100+ MB installs, versus a few MB for Tauri |

**Consequences:** keep platform APIs behind small adapters (storage, haptics, share, file save) from v1. Capacitor is at 8.x as of July 2026 ([Capacitor 8.5 release](https://ionic.io/blog/capacitor-8-5-released)); re-check versions when this phase starts. Capacitor itself officially targets only iOS, Android and the web. Desktop needs a third-party Electron platform (Capawesome's MIT-licensed one, announced July 2026, replacing the unmaintained community plugin), which brings Electron's large installs. Choosing it would mean one shell tool and shared plugins; Tauri stays the pick for smaller, official desktop builds, revisited when this phase starts.
