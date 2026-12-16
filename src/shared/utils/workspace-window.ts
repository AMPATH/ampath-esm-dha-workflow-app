import type React from 'react';
import { useEffect, useLayoutEffect } from 'react';
import { getGlobalStore, launchWorkspace2 } from '@openmrs/esm-framework';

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

type OpenedWindows = Array<{
  windowName: string;
  maximized?: boolean;
  openedWorkspaces?: Array<{ workspaceName: string }>;
}>;

/**
 * Launch a workspace and maximise its window in the same step.
 *
 * Maximising from inside the workspace (useMaximizedWorkspace) only happens once its code has
 * loaded and mounted, about half a second later. Until then the window sits at its normal
 * width and the page behind it shrinks to the remaining space and grows its own scrollbar,
 * which flashes up in the middle of the screen. launchWorkspace2 has put the window in the
 * store by the time it resolves, so maximising right after puts both changes in one render.
 */
export async function launchMaximizedWorkspace<Props extends object>(workspaceName: string, workspaceProps?: Props) {
  const launched = await launchWorkspace2<Props, object, object>(workspaceName, workspaceProps);
  try {
    const store = getGlobalStore<{ openedWindows?: OpenedWindows }>('workspace2');
    const windowName = store
      .getState()
      .openedWindows?.find((w) => w.openedWorkspaces?.some((ws) => ws.workspaceName === workspaceName))?.windowName;
    if (windowName) {
      maximizeWindow(windowName);
    }
  } catch {
    // Store shape changed: useMaximizedWorkspace in the workspace still maximises it on mount.
  }
  return launched;
}

/** Open this workspace's window maximised once, when it mounts (tables need the room). */
export function useMaximizedWorkspace(windowName?: string) {
  useEffect(() => {
    if (windowName) maximizeWindow(windowName);
  }, [windowName]);
}

/**
 * Give this workspace's window a width between the framework's fixed sizes (narrow 26.25rem,
 * wider 32.25rem, extra-wide 48.25rem). The framework sizes the window, and moves the page
 * aside for it, from a `--workspaceWidth` variable on the window's outer container; this finds
 * that container above `ref` and overrides the variable there, restoring it on unmount. If the
 * framework's markup changes so the container isn't found, the window keeps its routes.json
 * width.
 *
 * The framework animates the window's width (0.5s). Changing it right after the window opens
 * made the drawer visibly slide wider, so the width is set before the first paint
 * (useLayoutEffect) with that animation switched off for this window.
 */
export function useWorkspaceWidth(ref: React.RefObject<HTMLElement>, width: string) {
  useLayoutEffect(() => {
    let container: HTMLElement | null = null;
    const animated: HTMLElement[] = [];
    for (let node = ref.current?.parentElement ?? null; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/\bwidth\b/.test(style.transitionProperty) || style.transitionProperty === 'all') {
        if (style.transitionDuration.split(',').some((d) => parseFloat(d) > 0)) {
          animated.push(node);
        }
      }
      const own = style.getPropertyValue('--workspaceWidth').trim();
      const inherited = node.parentElement
        ? getComputedStyle(node.parentElement).getPropertyValue('--workspaceWidth').trim()
        : '';
      if (own && !inherited) {
        container = node; // the element that sets the variable, not one that inherits it
        break;
      }
    }
    if (!container) {
      return;
    }
    animated.forEach((node) => node.style.setProperty('transition', 'none'));
    container.style.setProperty('--workspaceWidth', width);
    return () => {
      container?.style.removeProperty('--workspaceWidth');
      animated.forEach((node) => node.style.removeProperty('transition'));
    };
  }, [ref, width]);
}
