import { Button } from 'react-aria-components';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { m } from '../paraglide/messages.js';

/**
 * Registers the service worker, and when a new version has downloaded,
 * offers a quiet "Reload" instead of reloading mid-edit (ADR-009).
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className="toast update-toast" role="status">
      <span className="toast-text">{m.update_ready()}</span>
      <Button onPress={() => void updateServiceWorker(true)}>{m.update_reload()}</Button>
    </div>
  );
}
