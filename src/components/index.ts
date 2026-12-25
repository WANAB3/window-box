import { WindowBoxElement } from './window-box.js';
import { WindowBoxSettingsElement } from './window-box-settings.js';

export { WindowBoxElement, WindowBoxSettingsElement };
export type {
  DefaultSourcesContext, DefaultSourcesFactory, ManagedSourceSuite, PermissionResult, PermissionResults, SourceChange, SourceError,
  WindowBoxRoom,
} from './window-box.js';

/** Defines both elements, unless they are or nothing can be defined here, as on a server. */
export function defineWindowBoxElements(): void {
  if (typeof customElements === 'undefined') return;
  if (!customElements.get('window-box')) customElements.define('window-box', WindowBoxElement);
  // Second, so that it finds the elements it belongs to upgraded.
  if (!customElements.get('window-box-settings')) customElements.define('window-box-settings', WindowBoxSettingsElement);
}

defineWindowBoxElements();
