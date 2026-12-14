import React, { useEffect, useRef, useState } from 'react';
import { SkeletonText } from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import { useConfig } from '@openmrs/esm-framework';
import { type ConfigObject } from '../../../config-schema';
import styles from './live-status.scss';

const DEFAULT_INTERVAL_SECONDS = 120;
const DEFAULT_IDLE_MINUTES = 10;
/** Longest wait after repeated failures, so a struggling server isn't hammered. */
const MAX_BACKOFF_MS = 10 * 60_000;
/** ±15% so screens opened together don't all call the server in the same second. */
const JITTER = 0.15;

/** Re-render every `intervalMs` so relative times ("2 min ago") keep counting. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** "just now", "2 min ago", "1 h ago", or the time for anything older than a few hours. */
export function formatAgo(date: Date, now: number) {
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 180) return `${Math.floor(minutes / 60)} h ago`;
  return `at ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

/** The configured auto-refresh interval in ms (0 = off). */
export function useAutoRefreshInterval() {
  const config = useConfig<ConfigObject>();
  const seconds = config?.autoRefreshIntervalSeconds ?? DEFAULT_INTERVAL_SECONDS;
  return Math.max(0, seconds) * 1000;
}

const jittered = (ms: number) => Math.round(ms * (1 - JITTER + Math.random() * 2 * JITTER));

export interface AutoRefreshState {
  /** Auto-refresh is on (interval > 0 and enabled). */
  active: boolean;
  /** Paused because nobody has used the page for a while. */
  paused: boolean;
}

/**
 * Keeps a page's data fresh without flooding a central server used by many facilities:
 * - refreshes every `autoRefreshIntervalSeconds` (config; 0 = off), with ±15% jitter;
 * - only while the browser tab is visible;
 * - pauses after `autoRefreshIdleMinutes` without mouse/keyboard activity, and catches up as
 *   soon as someone uses the page again;
 * - after a failure, waits longer (×2 each time, up to 10 min) before trying again;
 * - when the user comes back to a tab whose data is older than the interval, refreshes once.
 * Pass enabled=false when the data can't change (e.g. a past date range).
 */
export function useAutoRefresh(
  refresh: () => void,
  lastUpdated: Date | null,
  enabled = true,
  failed = false,
): AutoRefreshState {
  const config = useConfig<ConfigObject>();
  const intervalMs = useAutoRefreshInterval();
  const idleMs = Math.max(0, config?.autoRefreshIdleMinutes ?? DEFAULT_IDLE_MINUTES) * 60_000;
  const active = enabled && intervalMs > 0;

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const lastUpdatedRef = useRef(lastUpdated);
  lastUpdatedRef.current = lastUpdated;
  const failuresRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  // Count consecutive failures for the backoff; reset on success.
  useEffect(() => {
    failuresRef.current = failed ? failuresRef.current + 1 : 0;
  }, [failed, lastUpdated]);

  useEffect(() => {
    if (!active) return;
    let timer: number | undefined;

    const isIdle = () => idleMs > 0 && Date.now() - lastActivityRef.current >= idleMs;
    const delay = () =>
      failuresRef.current > 0
        ? Math.min(intervalMs * 2 ** failuresRef.current, Math.max(MAX_BACKOFF_MS, intervalMs))
        : intervalMs;
    const isStale = () => !lastUpdatedRef.current || Date.now() - lastUpdatedRef.current.getTime() >= delay();

    const setPausedState = (value: boolean) => {
      if (pausedRef.current !== value) {
        pausedRef.current = value;
        setPaused(value);
      }
    };

    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, jittered(delay()));
    };

    function tick() {
      if (document.visibilityState !== 'visible') return schedule();
      if (isIdle()) {
        setPausedState(true); // no timer while idle; activity wakes it up
        return;
      }
      if (isStale()) refreshRef.current();
      schedule();
    }

    // Someone is using the page again: resume, and catch up if the data is old.
    const onActivity = () => {
      lastActivityRef.current = Date.now();
      if (pausedRef.current) {
        setPausedState(false);
        if (isStale()) refreshRef.current();
        schedule();
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible' && !isIdle() && isStale()) refreshRef.current();
    };

    const activityEvents = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    activityEvents.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisible);
    schedule();

    return () => {
      window.clearTimeout(timer);
      activityEvents.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener('visibilitychange', onVisible);
      setPausedState(false);
    };
  }, [active, intervalMs, idleMs]);

  return { active, paused: active && paused };
}

interface LiveStatusProps {
  lastUpdated: Date | null;
  /** The most recent refresh failed: the data shown is from lastUpdated. */
  failed?: boolean;
  refreshing?: boolean;
  onRefresh: () => void;
  /** Accessible name for the button, e.g. "Refresh queue". */
  refreshLabel?: string;
  /** false when the data can't change (e.g. a past date range): no "Live" wording or pulse. */
  live?: boolean;
  /** From useAutoRefresh: paused while idle, or auto-refresh turned off in config. */
  autoRefresh?: AutoRefreshState;
}

/** "● Live · updated 2 min ago  [⟳ Refresh]" — shared by the queue and registration pages. */
const LiveStatus: React.FC<LiveStatusProps> = ({
  lastUpdated,
  failed = false,
  refreshing = false,
  onRefresh,
  refreshLabel = 'Refresh',
  live = true,
  autoRefresh,
}) => {
  const now = useNow();
  const intervalMs = useAutoRefreshInterval();
  const isLive = live && (autoRefresh ? autoRefresh.active : intervalMs > 0);
  const isPaused = isLive && !!autoRefresh?.paused;
  const every = intervalMs >= 60_000 ? `${Math.round(intervalMs / 60_000)} min` : `${Math.round(intervalMs / 1000)} s`;
  const prefix = isPaused ? 'Paused · ' : isLive ? 'Live · ' : '';
  const hint = isPaused
    ? ' Auto-refresh is paused while the page is idle; it resumes when you use the page.'
    : isLive
      ? ` Refreshes automatically every ${every}.`
      : '';
  return (
    <div className={styles.liveStatus}>
      {!lastUpdated && refreshing && <SkeletonText className={styles.statusSkeleton} />}
      {lastUpdated && (
        <span
          className={`${styles.status} ${failed ? styles.statusStale : ''} ${isLive && !isPaused ? '' : styles.statusStatic}`}
          title={`Last updated ${lastUpdated.toLocaleTimeString('en-GB')}.${hint}`}
          aria-live="polite"
        >
          <span className={styles.statusDot} aria-hidden />
          {failed
            ? `Couldn't refresh · showing ${formatAgo(lastUpdated, now)}`
            : `${prefix}updated ${formatAgo(lastUpdated, now)}`}
        </span>
      )}
      <button
        type="button"
        className={styles.refreshButton}
        onClick={onRefresh}
        disabled={refreshing}
        aria-label={refreshLabel}
      >
        <Renew size={16} className={refreshing ? styles.spin : undefined} />
        <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
      </button>
    </div>
  );
};

export default LiveStatus;
