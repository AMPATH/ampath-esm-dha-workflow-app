import { useEffect } from 'react';
import { getGlobalStore } from '@openmrs/esm-framework';

/**
 * Open the window maximised: the table needs the room. The framework doesn't export a maximise
 * action yet, so set the flag on its 'workspace2' global store (the same state the header's
 * maximise button changes). The user can still restore it with that button.
 */
export function maximizeWindow(windowName: string) {
  try {
    const store = getGlobalStore<{ openedWindows?: Array<{ windowName: string; maximized?: boolean }> }>('workspace2');
    const { openedWindows } = store.getState();
    if (!openedWindows?.some((w) => w.windowName === windowName && !w.maximized)) return;
    store.setState({
      openedWindows: openedWindows.map((w) => (w.windowName === windowName ? { ...w, maximized: true } : w)),
    });
  } catch {
    // Store shape changed in a future framework version: just stay at the normal width.
  }
}

/** Open this workspace's window maximised once, when it mounts (tables need the room). */
export function useMaximizedWorkspace(windowName?: string) {
  useEffect(() => {
    if (windowName) maximizeWindow(windowName);
  }, [windowName]);
}
