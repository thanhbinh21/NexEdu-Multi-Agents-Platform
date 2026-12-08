const DEFAULT_POLICY = Object.freeze({
  startupGraceMs: 120_000,
  pollIntervalMs: 1_000,
  unhealthyGraceMs: 15_000,
  stableForMs: 60_000,
  maxRestarts: 5,
  restartDelaysMs: Object.freeze([1_000, 2_000, 4_000, 8_000, 16_000]),
});

function safeCode(error) {
  const code = error && typeof error === 'object' ? error.code : undefined;
  return typeof code === 'string' && /^[A-Z0-9_]{1,48}$/u.test(code) ? code : 'UNKNOWN';
}

export function createAuthDevelopmentSupervisor({
  spawnAuth,
  probeLiveness,
  verifyAuthTarget,
  stopOwnedTree,
  waitForProcessExit,
  waitForPortRelease,
  onEvent = () => {},
  policy = {},
}) {
  const settings = { ...DEFAULT_POLICY, ...policy };
  if (!Array.isArray(settings.restartDelaysMs) || settings.restartDelaysMs.length === 0
    || !Number.isInteger(settings.maxRestarts) || settings.maxRestarts < 0) {
    throw new TypeError('Invalid Auth recovery retry policy');
  }

  let currentChild = null;
  let lastPid = null;
  let hasOwnedProcess = false;
  let started = false;
  let stopping = false;
  let state = 'idle';
  let generation = 0;
  let restartCount = 0;
  let monitorTimer = null;
  let restartTimer = null;
  let recoveryPromise = null;
  let launchPromise = null;
  let stopPromise = null;
  let childStartedAt = 0;
  let healthySince = null;
  let outageSince = null;
  let hasBeenLive = false;

  function emit(event, metadata = {}) {
    try {
      onEvent(event, { timestamp: new Date().toISOString(), service: '@lms/auth-service', role: 'api', ...metadata });
    } catch {
      // Diagnostics must not interrupt service recovery.
    }
  }

  function clearMonitor() {
    if (monitorTimer !== null) clearTimeout(monitorTimer);
    monitorTimer = null;
  }

  function clearRestart() {
    if (restartTimer !== null) clearTimeout(restartTimer);
    restartTimer = null;
  }

  function scheduleMonitor(delay = settings.pollIntervalMs) {
    clearMonitor();
    if (!stopping && !recoveryPromise && currentChild) {
      monitorTimer = setTimeout(() => { void checkLiveness(); }, delay);
    }
  }

  async function checkLiveness() {
    monitorTimer = null;
    const child = currentChild;
    const currentGeneration = generation;
    if (stopping || recoveryPromise || !child) return;

    let live = false;
    try {
      live = await probeLiveness();
    } catch {
      live = false;
    }
    if (stopping || recoveryPromise || currentChild !== child || generation !== currentGeneration) return;

    const now = Date.now();
    if (live) {
      state = 'live';
      hasBeenLive = true;
      outageSince = null;
      healthySince ??= now;
      if (restartCount > 0 && now - healthySince >= settings.stableForMs) {
        restartCount = 0;
        emit('SERVICE_RECOVERY_RESET', { pid: child.pid ?? null });
      }
    } else if (!hasBeenLive && now - childStartedAt < settings.startupGraceMs) {
      state = 'starting';
      healthySince = null;
    } else {
      state = 'unhealthy';
      healthySince = null;
      outageSince ??= now;
      if (now - outageSince >= settings.unhealthyGraceMs) {
        emit('SERVICE_LIVENESS_LOST', { pid: child.pid ?? null });
        void recover(child, { code: null, signal: null, reasonCode: 'AUTH_LIVEZ_UNAVAILABLE' });
        return;
      }
    }
    scheduleMonitor();
  }

  function scheduleRecovery(metadata) {
    if (stopping) return;
    if (restartCount >= settings.maxRestarts) {
      state = 'exhausted';
      emit('SERVICE_RECOVERY_EXHAUSTED', { ...metadata, attempt: restartCount + 1 });
      return;
    }

    restartCount += 1;
    const delayMs = settings.restartDelaysMs[Math.min(restartCount - 1, settings.restartDelaysMs.length - 1)];
    state = 'backoff';
    emit('SERVICE_RECOVERY_SCHEDULED', { ...metadata, attempt: restartCount, delayMs });
    clearRestart();
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (stopping) return;
      void launch();
    }, delayMs);
  }

  function recover(child, metadata) {
    if (stopping) return Promise.resolve();
    if (recoveryPromise) return recoveryPromise;
    clearMonitor();
    state = 'recovering';
    const task = Promise.resolve().then(async () => {
      if (child) {
        try {
          await stopOwnedTree(child, 'SIGTERM');
          await waitForProcessExit(child);
        } catch (error) {
          emit('SERVICE_RECOVERY_BLOCKED', {
            pid: child.pid ?? null,
            attempt: restartCount + 1,
            reasonCode: safeCode(error),
          });
          state = 'blocked';
          return;
        }
      }
      if (currentChild === child) currentChild = null;

      let portReleased = false;
      try { portReleased = await waitForPortRelease(); } catch { portReleased = false; }
      if (stopping) return;
      if (!portReleased) {
        state = 'blocked';
        emit('SERVICE_RECOVERY_BLOCKED', {
          pid: child?.pid ?? null,
          attempt: restartCount + 1,
          reasonCode: 'AUTH_PORT_STILL_OWNED',
        });
        return;
      }
      scheduleRecovery(metadata);
    });
    const tracked = task.finally(() => {
      if (recoveryPromise === tracked) recoveryPromise = null;
    });
    recoveryPromise = tracked;
    return recoveryPromise;
  }

  function launch() {
    if (stopping) return Promise.resolve();
    if (launchPromise) return launchPromise;
    state = 'starting';
    const task = Promise.resolve().then(async () => {
      try {
        await verifyAuthTarget();
      } catch (error) {
        if (stopping) return;
        emit('SERVICE_START_FAILED', { pid: null, errorCode: safeCode(error) });
        state = 'blocked';
        emit('SERVICE_RECOVERY_BLOCKED', { attempt: restartCount + 1, reasonCode: 'AUTH_TARGET_UNVERIFIED' });
        return;
      }
      if (stopping) return;

      try {
        const child = spawnAuth();
        if (stopping) {
          if (child) {
            await stopOwnedTree(child, 'SIGTERM');
            await waitForProcessExit(child);
            try { await waitForPortRelease(); } catch { /* report through the normal stop path */ }
          }
          return;
        }
        currentChild = child;
        lastPid = child.pid ?? null;
        hasOwnedProcess = true;
        generation += 1;
        const childGeneration = generation;
        childStartedAt = Date.now();
        healthySince = null;
        outageSince = null;
        hasBeenLive = false;
        state = 'starting';
        emit('SERVICE_STARTED', { pid: child.pid ?? null, attempt: restartCount });
        child.once('error', (error) => {
          if (stopping || generation !== childGeneration || currentChild !== child) return;
          emit('SERVICE_START_FAILED', { pid: child.pid ?? null, errorCode: safeCode(error) });
          void recover(child, { pid: child.pid ?? null, code: null, signal: null, reasonCode: 'AUTH_START_FAILED' });
        });
        child.once('exit', (code, signal) => {
          if (stopping || generation !== childGeneration || currentChild !== child) return;
          emit('SERVICE_EXITED', { pid: child.pid ?? null, code, signal });
          void recover(child, { pid: child.pid ?? null, code, signal, reasonCode: 'AUTH_PROCESS_EXITED' });
        });
        scheduleMonitor();
      } catch (error) {
        if (stopping) return;
        emit('SERVICE_START_FAILED', { pid: null, errorCode: safeCode(error) });
        await recover(null, { pid: null, code: null, signal: null, reasonCode: 'AUTH_START_FAILED' });
      }
    });
    const tracked = task.finally(() => {
      if (launchPromise === tracked) launchPromise = null;
    });
    launchPromise = tracked;
    return launchPromise;
  }

  async function start() {
    if (started) return;
    started = true;
    await launch();
  }

  async function stop(signal = 'SIGTERM') {
    if (stopPromise) return stopPromise;
    stopping = true;
    state = 'stopping';
    clearMonitor();
    clearRestart();
    stopPromise = (async () => {
      if (recoveryPromise) await recoveryPromise;
      if (launchPromise) await launchPromise;
      const child = currentChild;
      let cleanupComplete = true;
      if (child) {
        try { await stopOwnedTree(child, signal); } catch (error) {
          cleanupComplete = false;
          emit('SERVICE_STOP_INCOMPLETE', { pid: child.pid ?? null, reasonCode: safeCode(error) });
        }
        try { await waitForProcessExit(child); } catch (error) {
          cleanupComplete = false;
          emit('SERVICE_STOP_INCOMPLETE', { pid: child.pid ?? null, reasonCode: safeCode(error) });
        }
      }
      if (currentChild === child) currentChild = null;
      if (hasOwnedProcess) {
        let portReleased = false;
        try { portReleased = await waitForPortRelease(); } catch { portReleased = false; }
        if (!portReleased) {
          cleanupComplete = false;
          emit('SERVICE_STOP_INCOMPLETE', { pid: child?.pid ?? lastPid, reasonCode: 'AUTH_PORT_STILL_OWNED' });
        }
      }
      state = cleanupComplete ? 'stopped' : 'stop-incomplete';
      if (cleanupComplete) emit('SERVICE_STOPPED', { pid: child?.pid ?? lastPid, signal });
    })();
    return stopPromise;
  }

  return { start, stop, getStatus: () => state };
}

export { DEFAULT_POLICY as AUTH_DEVELOPMENT_RECOVERY_DEFAULTS };
