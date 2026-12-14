import { act, renderHook } from '@testing-library/react';
import { useConfig } from '@openmrs/esm-framework';
import { useAutoRefresh } from './live-status.component';

// Only useConfig is needed; the full framework mock pulls in ESM deps jest can't parse here.
jest.mock('@openmrs/esm-framework', () => ({ useConfig: jest.fn() }));

const mockUseConfig = jest.mocked(useConfig);

const MIN = 60_000;

describe('useAutoRefresh', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // No jitter in tests: Math.random() = 0.5 gives exactly the configured interval.
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    mockUseConfig.mockReturnValue({ autoRefreshIntervalSeconds: 120, autoRefreshIdleMinutes: 10 } as never);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function setup(enabled = true, failed = false) {
    const refresh = jest.fn();
    let lastUpdated = new Date();
    const hook = renderHook(({ updated, isFailed }) => useAutoRefresh(refresh, updated, enabled, isFailed), {
      initialProps: { updated: lastUpdated, isFailed: failed },
    });
    // Simulate a successful refresh: the page updates lastUpdated.
    refresh.mockImplementation(() => {
      lastUpdated = new Date();
      hook.rerender({ updated: lastUpdated, isFailed: failed });
    });
    return { refresh, hook };
  }

  it('refreshes at the configured interval, not every minute', () => {
    const { refresh } = setup();
    act(() => jest.advanceTimersByTime(1 * MIN));
    expect(refresh).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1 * MIN));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(2 * MIN));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('does nothing when auto-refresh is turned off in config', () => {
    mockUseConfig.mockReturnValue({ autoRefreshIntervalSeconds: 0, autoRefreshIdleMinutes: 10 } as never);
    const { refresh, hook } = setup();
    act(() => jest.advanceTimersByTime(30 * MIN));
    expect(refresh).not.toHaveBeenCalled();
    expect(hook.result.current.active).toBe(false);
  });

  it('does nothing when disabled (e.g. a past date range)', () => {
    const { refresh } = setup(false);
    act(() => jest.advanceTimersByTime(30 * MIN));
    expect(refresh).not.toHaveBeenCalled();
  });

  it('pauses when the page is idle and catches up on the next interaction', () => {
    const { refresh, hook } = setup();
    // 10 idle minutes: refreshes at 2, 4, 6, 8, then pauses at the 10-minute tick.
    act(() => jest.advanceTimersByTime(10 * MIN));
    expect(hook.result.current.paused).toBe(true);
    const callsWhenPaused = refresh.mock.calls.length;

    act(() => jest.advanceTimersByTime(60 * MIN));
    expect(refresh).toHaveBeenCalledTimes(callsWhenPaused); // no calls while idle

    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(hook.result.current.paused).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(callsWhenPaused + 1); // stale data: one catch-up call
  });

  it('backs off after a failure instead of retrying at the normal rate', () => {
    const { refresh } = setup(true, true);
    refresh.mockImplementation(() => {}); // failing: lastUpdated never moves
    act(() => jest.advanceTimersByTime(2 * MIN));
    expect(refresh).not.toHaveBeenCalled(); // first wait is doubled (4 min)
    act(() => jest.advanceTimersByTime(2 * MIN));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
