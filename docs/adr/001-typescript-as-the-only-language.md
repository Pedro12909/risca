# ADR-001: TypeScript as the only language

**Status:** Accepted. **Decision:** write the whole app in strict TypeScript.

| Option | For | Against |
| --- | --- | --- |
| **TypeScript (chosen)** | Types catch data-model mistakes early, which matters once sync makes bad data spread; first-class in every option below | A build step and some type noise |
| Plain JavaScript | No build step for types, faster to start | Refactors of the data model become risky |
| Dart (Flutter) or Kotlin Multiplatform | One language for web and native | Web output is heavy and weaker for accessibility; see ADR-008 |

**Consequences:** shared types for records, operations and the sync protocol, used by both the app and the v3 relay (for example Hono on AWS Lambda or Node). **[A2]** is confirmed.
