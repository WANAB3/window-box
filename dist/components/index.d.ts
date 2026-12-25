import { WindowBoxElement } from './window-box.js';
import { WindowBoxSettingsElement } from './window-box-settings.js';
export { WindowBoxElement, WindowBoxSettingsElement };
export type { DefaultSourcesContext, DefaultSourcesFactory, ManagedSourceSuite, PermissionResult, PermissionResults, SourceChange, SourceError, WindowBoxRoom, } from './window-box.js';
/** Defines both elements, unless they are or nothing can be defined here, as on a server. */
export declare function defineWindowBoxElements(): void;
