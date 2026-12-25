import { WindowBoxElement } from './components/index.js';
import { createBrowserSources } from './inputs/index.js';

export * from './core/index.js';
export * from './inputs/index.js';
export * from './components/index.js';

WindowBoxElement.registerDefaultSources(({ element, engine, device, onSourceError }) => {
  const suite = createBrowserSources({
    config: engine.config, device, pointer: { element },
    camera: { deferUntilGranted: true, onError: error => onSourceError(error, 'camera') },
  });
  const detach = suite.lag.attachToEngine(engine);
  return {
    sources: suite.sources,
    needsPermission: suite.needsPermission,
    requestPermissions: () => suite.requestPermissions(),
    onFrameDrawn(beganMs) {
      suite.lag.drawn(beganMs);
      return suite.lag.pause();
    },
    dispose() {
      detach();
      suite.dispose();
    },
  };
});
