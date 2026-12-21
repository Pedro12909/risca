import '@fontsource-variable/figtree';
import './ui/styles/theme.css';
import './ui/styles/app.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { systemClock } from './domain/clock';
import { Planner } from './domain/planner';
import { m } from './paraglide/messages.js';
import { cryptoRandomBytes } from './platform/randomBytes';
import { requestPersistentStorage } from './platform/persistentStorage';
import { RiscaDatabase } from './storage/database';
import { DexieRepository } from './storage/dexieRepository';
import { App } from './ui/App';

const element = document.getElementById('root');
if (element === null) {
  throw new Error('Missing #root element in index.html');
}
const root = createRoot(element);

async function start(): Promise<void> {
  const repository = new DexieRepository(new RiscaDatabase());
  const planner = await Planner.open({
    repository,
    clock: systemClock,
    randomBytes: cryptoRandomBytes,
    defaultListNames: [
      m.default_list_someday(),
      m.default_list_groceries(),
      m.default_list_wishlist(),
    ],
  });
  root.render(
    <StrictMode>
      <App planner={planner} repository={repository} />
    </StrictMode>,
  );
  void requestPersistentStorage();
}

start().catch((error: unknown) => {
  console.error(error);
  root.render(<p className="fatal">{m.app_loading_failed()}</p>);
});
