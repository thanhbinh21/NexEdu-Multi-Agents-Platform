import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export { createAuthDevelopmentSupervisor } from './auth-supervisor.mjs';

const runtimeByChild = new WeakMap();
const PROCESS_POLL_MS = 1_000;
const SHUTDOWN_GRACE_MS = 20_000;
const SHUTDOWN_TIMEOUT_MS = 30_000;
const WINDOWS_QUERY_INFORMATION = 0x00101400;
const WINDOWS_TERMINATE_QUERY_SYNCHRONIZE = 0x00101401;

const windowsNativeType = [
  'using System;',
  'using System.Globalization;',
  'using System.Runtime.InteropServices;',
  'public static class NexEduAuthOwnedProcessNative {',
  '  [DllImport("kernel32.dll", SetLastError=true)] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);',
  '  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool GetProcessTimes(IntPtr handle, out long creation, out long exit, out long kernel, out long user);',
  '  [DllImport("kernel32.dll", SetLastError=true)] public static extern bool TerminateProcess(IntPtr handle, uint code);',
  '  [DllImport("kernel32.dll", SetLastError=true)] public static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);',
  '  [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr handle);',
  '  public static bool GetCreationMicroseconds(IntPtr handle, out long value) {',
  '    long creation, exit, kernel, user;',
  '    bool ok = GetProcessTimes(handle, out creation, out exit, out kernel, out user);',
  '    value = ok ? creation / 10L : 0L;',
  '    return ok;',
  '  }',
  '}',
].join('\n');

function safeError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function parseJsonOutput(output) {
  const normalized = output.trim();
  if (!normalized) return [];
  const parsed = JSON.parse(normalized);
  return Array.isArray(parsed) ? parsed : [parsed];
}

function execFileText(command, args, options) {
  return new Promise((resolve, reject) => {
    const { failureCode, ...execOptions } = options;
    execFile(command, args, execOptions, (error, stdout) => {
      if (error) {
        reject(safeError(failureCode ?? 'AUTH_PROCESS_SNAPSHOT_FAILED'));
        return;
      }
      resolve(stdout);
    });
  });
}

async function windowsProcessTable(parentPids, ownedPids, extraPids = []) {
  const safeParentPids = [...new Set(parentPids.filter((pid) => Number.isSafeInteger(pid) && pid > 0))];
  const safeOwnedPids = [...new Set(ownedPids.filter((pid) => Number.isSafeInteger(pid) && pid > 0))];
  const safeExtraPids = [...new Set(extraPids.filter((pid) => Number.isSafeInteger(pid) && pid > 0))];
  const parentPidsJson = JSON.stringify(safeParentPids);
  const ownedPidsJson = JSON.stringify(safeOwnedPids);
  const extraPidsJson = JSON.stringify(safeExtraPids);
  const script = [
    "$ErrorActionPreference = 'Stop'",
    `Add-Type -TypeDefinition @'\n${windowsNativeType}\n'@`,
    `$parentIds = ConvertFrom-Json '${parentPidsJson}'`,
    `$candidateIds = [System.Collections.Generic.HashSet[int]]::new()`,
    `$ownedIds = ConvertFrom-Json '${ownedPidsJson}'`,
    `$extraIds = ConvertFrom-Json '${extraPidsJson}'`,
    'foreach ($ownedId in $ownedIds) { [void]$candidateIds.Add([int]$ownedId) }',
    '$processes = @(Get-CimInstance Win32_Process)',
    '$expanded = $true',
    'while ($expanded) {',
    '  $expanded = $false',
    '  foreach ($process in $processes) {',
    '    if ($candidateIds.Contains([int]$process.ParentProcessId) -and $candidateIds.Add([int]$process.ProcessId)) { $expanded = $true }',
    '  }',
    '}',
    '$rows = $processes | ForEach-Object {',
    '  $id = [int]$_.ProcessId; $parent = [int]$_.ParentProcessId; $identity = $null; $identityState = "not-candidate"',
    '  if (($parentIds -contains $id) -or $candidateIds.Contains($id) -or ($extraIds -contains $id)) {',
    '    $identityState = "unavailable"',
    `    $handle = [NexEduAuthOwnedProcessNative]::OpenProcess(${WINDOWS_QUERY_INFORMATION}, $false, [uint32]$id)`,
    '    if ($handle -eq [IntPtr]::Zero) { if ([Runtime.InteropServices.Marshal]::GetLastWin32Error() -eq 87) { $identityState = "gone" } }',
    '    else {',
    '      try {',
    '        $wait = [NexEduAuthOwnedProcessNative]::WaitForSingleObject($handle, 0)',
    '        if ($wait -eq 0) { $identityState = "exiting" }',
    '        elseif ($wait -eq 258) {',
    '          [long]$created = 0',
    '          if ([NexEduAuthOwnedProcessNative]::GetCreationMicroseconds($handle, [ref]$created)) { $identity = $created.ToString([Globalization.CultureInfo]::InvariantCulture); $identityState = "captured" }',
    '          elseif ([Runtime.InteropServices.Marshal]::GetLastWin32Error() -eq 87) { $identityState = "gone" }',
    '        }',
    '      }',
    '      finally { [void][NexEduAuthOwnedProcessNative]::CloseHandle($handle) }',
    '    }',
    '  }',
    '  [pscustomobject]@{ pid = $id; ppid = $parent; identity = $identity; identityState = $identityState }',
    '}',
    'ConvertTo-Json -InputObject @($rows) -Compress',
  ].join('\n');
  const output = await execFileText('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10_000,
    maxBuffer: 2 * 1024 * 1024,
    failureCode: 'AUTH_PROCESS_SNAPSHOT_FAILED',
  });
  return parseJsonOutput(output).map((row) => ({
    pid: Number(row.pid),
    ppid: Number(row.ppid),
    identity: typeof row.identity === 'string' && /^\d+$/u.test(row.identity) ? row.identity : undefined,
    identityState: String(row.identityState),
  })).filter((row) => Number.isSafeInteger(row.pid) && row.pid > 0);
}

async function unixProcessTable() {
  const output = await execFileText('ps', ['-eo', 'pid=,ppid=,pgid=,lstart='], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 5_000,
    maxBuffer: 2 * 1024 * 1024,
    failureCode: 'AUTH_PROCESS_SNAPSHOT_FAILED',
  });
  const rows = [];
  for (const line of output.split(/\r?\n/u)) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/u);
    if (!match) continue;
    const [pid, ppid, pgid] = match.slice(1, 4).map(Number);
    rows.push({ pid, ppid, pgid, identity: match[4].trim() });
  }
  return rows;
}

async function processTable(state, extraPids = []) {
  if (process.platform !== 'win32') return unixProcessTable();
  return windowsProcessTable(
    [state.parentPid],
    [state.rootPid, ...[...state.records.values()].map((record) => record.pid)],
    extraPids,
  );
}

async function readWindowsProcessIdentity(pid) {
  const rows = await windowsProcessTable([pid], []);
  const row = rows.find((item) => item.pid === pid);
  return row?.identityState === 'captured' ? row.identity : undefined;
}

function currentIdentity(row, record) {
  return row?.pid === record.pid && row.identity === record.identity;
}

function addRecord(state, row, parentPid, depth) {
  if (!row || !Number.isSafeInteger(row.pid) || row.pid <= 0 || !row.identity) return;
  const key = `${row.pid}:${row.identity}`;
  if (!state.records.has(key)) state.records.set(key, { pid: row.pid, identity: row.identity, parentPid, depth });
}

function windowsRootIsOwned(state, root, parent) {
  return root?.ppid === state.parentPid
    && root.identity
    && parent?.identity === state.parentIdentity
    && root.identity !== undefined
    && BigInt(root.identity) >= BigInt(state.parentIdentity);
}

function unixRootIsOwned(state, root) {
  return root?.ppid === state.parentPid && root.pgid === state.rootPid && Boolean(root.identity);
}

function captureOwnedProcesses(state) {
  if (state.capturePromise) return state.capturePromise;
  state.capturePromise = (async () => {
    try {
      if (process.platform === 'win32') {
        state.parentIdentity = state.parentIdentity ?? await state.parentIdentityPromise;
        if (!state.parentIdentity) throw safeError('AUTH_PROCESS_OWNERSHIP_UNCERTAIN');
      }
      state.ownershipAmbiguous = false;
      let rows = await processTable(state);
      if (process.platform === 'win32') {
        let unresolvedPids = rows
          .filter((row) => row.identityState === 'unavailable' || row.identityState === 'exiting')
          .map((row) => row.pid);
        for (const retryDelayMs of [25, 75, 150]) {
          if (unresolvedPids.length === 0) break;
          await delay(retryDelayMs);
          rows = await processTable(state, unresolvedPids);
          const rowsByPid = new Map(rows.map((row) => [row.pid, row]));
          unresolvedPids = unresolvedPids.filter((pid) => {
            const row = rowsByPid.get(pid);
            return row && (row.identityState === 'unavailable' || row.identityState === 'exiting');
          });
        }
        if (unresolvedPids.length > 0) state.ownershipAmbiguous = true;
      }
      state.lastRows = rows;
      state.lastSnapshotFailed = false;
      const rowsByPid = new Map(rows.filter((row) => row.identityState !== 'gone').map((row) => [row.pid, row]));
      const root = rowsByPid.get(state.rootPid);

      if (!state.rootIdentity) {
        const parent = rowsByPid.get(state.parentPid);
        const validRoot = process.platform === 'win32'
          ? windowsRootIsOwned(state, root, parent)
          : unixRootIsOwned(state, root);
        if (validRoot) state.rootIdentity = root.identity;
      }
      if (state.rootIdentity && root?.identity === state.rootIdentity) addRecord(state, root, state.parentPid, 0);

      let hasLiveUnixAnchor = false;
      if (process.platform !== 'win32' && state.rootIdentity) {
        const knownGroupAnchor = [...state.records.values()].some((record) => {
          const row = rowsByPid.get(record.pid);
          return row?.pgid === state.rootPid && currentIdentity(row, record);
        });
        const rootAnchorIsLive = root?.pgid === state.rootPid && root.identity === state.rootIdentity;
        hasLiveUnixAnchor = rootAnchorIsLive || knownGroupAnchor;
        if (!hasLiveUnixAnchor && rows.some((row) => row.pgid === state.rootPid)) state.ownershipAmbiguous = true;
        if (hasLiveUnixAnchor) {
          for (const row of rows) {
            if (row.pgid === state.rootPid && row.identity && Date.parse(row.identity) >= Date.parse(state.rootIdentity)) {
              addRecord(state, row, row.ppid, Date.parse(row.identity));
            }
          }
        }
      }

      let changed = true;
      while (changed) {
        changed = false;
        const knownByPid = new Map();
        for (const record of state.records.values()) {
          const current = rowsByPid.get(record.pid);
          if (current && !current.identity && current.identityState !== 'gone') state.ownershipAmbiguous = true;
          if (currentIdentity(current, record)
            || (!rowsByPid.has(record.pid) && process.platform !== 'win32' && hasLiveUnixAnchor)) {
            knownByPid.set(record.pid, record);
          }
        }
        for (const row of rows) {
          if (!row.identity || state.records.has(`${row.pid}:${row.identity}`)) continue;
          const parent = knownByPid.get(row.ppid);
          if (!parent) continue;
          const currentParent = rowsByPid.get(parent.pid);
          if (currentParent && currentParent.identity !== parent.identity) continue;
          const startsAfterParent = process.platform === 'win32'
            ? BigInt(row.identity) >= BigInt(parent.identity)
            : Date.parse(row.identity) >= Date.parse(parent.identity);
          if (!startsAfterParent) continue;
          addRecord(state, row, parent.pid, parent.depth + 1);
          changed = true;
        }
      }
      return [...state.records.values()].filter((record) => currentIdentity(rowsByPid.get(record.pid), record));
    } catch (error) {
      state.lastSnapshotFailed = true;
      state.lastSnapshotCode = typeof error?.code === 'string' ? error.code : 'AUTH_PROCESS_SNAPSHOT_FAILED';
      return [];
    } finally {
      state.capturePromise = undefined;
    }
  })();
  return state.capturePromise;
}

async function terminateWindowsExact(records) {
  if (records.length === 0) return [];
  const targets = JSON.stringify(records.map(({ pid, identity }) => ({ pid, identity })));
  const script = [
    "$ErrorActionPreference = 'Stop'",
    `Add-Type -TypeDefinition @'\n${windowsNativeType}\n'@`,
    `$targets = ConvertFrom-Json '${targets}'`,
    '$result = foreach ($target in $targets) {',
    `  $handle = [NexEduAuthOwnedProcessNative]::OpenProcess(${WINDOWS_TERMINATE_QUERY_SYNCHRONIZE}, $false, [uint32]$target.pid)`,
    '  if ($handle -eq [IntPtr]::Zero) {',
    '    $nativeError = [Runtime.InteropServices.Marshal]::GetLastWin32Error()',
    '    $status = if ($nativeError -eq 87) { "gone" } else { "query-failed" }',
    '    [pscustomobject]@{ pid = $target.pid; status = $status }; continue',
    '  }',
    '  try {',
    '    $wait = [NexEduAuthOwnedProcessNative]::WaitForSingleObject($handle, 0)',
    '    if ($wait -eq 0) { [pscustomobject]@{ pid = $target.pid; status = "await-confirmation" }; continue }',
    '    if ($wait -ne 258) { [pscustomobject]@{ pid = $target.pid; status = "query-failed" }; continue }',
    '    [long]$created = 0',
    '    if (-not [NexEduAuthOwnedProcessNative]::GetCreationMicroseconds($handle, [ref]$created)) { [pscustomobject]@{ pid = $target.pid; status = "query-failed" }; continue }',
    '    if ($created.ToString([Globalization.CultureInfo]::InvariantCulture) -ne [string]$target.identity) { [pscustomobject]@{ pid = $target.pid; status = "identity-mismatch" }; continue }',
    '    if ([NexEduAuthOwnedProcessNative]::TerminateProcess($handle, 1)) { [void][NexEduAuthOwnedProcessNative]::WaitForSingleObject($handle, 5000); [pscustomobject]@{ pid = $target.pid; status = "terminated" } }',
    '    else { [pscustomobject]@{ pid = $target.pid; status = "await-confirmation" } }',
    '  } finally { [void][NexEduAuthOwnedProcessNative]::CloseHandle($handle) }',
    '}',
    'ConvertTo-Json -InputObject @($result) -Compress',
  ].join('\n');
  const output = await execFileText('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10_000,
    maxBuffer: 256 * 1024,
    failureCode: 'AUTH_PROCESS_TREE_STOP_FAILED',
  });
  return parseJsonOutput(output).map((row) => ({ pid: Number(row.pid), status: String(row.status) }));
}

async function signalUnixExact(records, signal) {
  const rows = await unixProcessTable();
  const rowsByPid = new Map(rows.map((row) => [row.pid, row]));
  const failures = [];
  for (const record of [...records].sort((left, right) => right.depth - left.depth)) {
    if (record.pid === process.pid) continue;
    const row = rowsByPid.get(record.pid);
    if (!row || row.identity !== record.identity) continue;
    try { process.kill(record.pid, signal); }
    catch (error) { if (error?.code !== 'ESRCH') failures.push(record.pid); }
  }
  return failures;
}

function runQuietNodeTool(root, script, args, env, timeoutMs) {
  return new Promise((resolve) => {
    const toolEnv = { ...env, OTEL_SDK_DISABLED: 'true' };
    delete toolEnv.NODE_OPTIONS;
    const child = spawn(process.execPath, [path.join(root, script), ...args], {
      cwd: root,
      env: toolEnv,
      stdio: 'ignore',
      windowsHide: true,
    });
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.off('error', onError);
      child.off('exit', onExit);
      resolve(result);
    };
    const onError = () => finish({ ok: false, code: 'AUTH_TARGET_CHECK_FAILED' });
    const onExit = (code) => finish({ ok: code === 0, code: code === 0 ? undefined : 'AUTH_TARGET_CHECK_FAILED' });
    const timer = setTimeout(() => {
      if (child.pid) child.kill('SIGTERM');
      finish({ ok: false, code: 'AUTH_TARGET_CHECK_TIMEOUT' });
    }, timeoutMs);
    timer.unref?.();
    child.once('error', onError);
    child.once('exit', onExit);
  });
}

export function createAuthProcessRuntime({ root, command, args, cwd = root, env = process.env, port = 3001 }) {
  if (!root || !path.isAbsolute(root) || !command || !Array.isArray(args) || !Number.isInteger(port) || port < 1 || port > 65_535) {
    throw safeError('AUTH_RUNTIME_CONFIGURATION_INVALID');
  }
  if (env.NODE_ENV && env.NODE_ENV !== 'development') throw safeError('AUTH_TARGET_UNVERIFIED');
  const childEnv = { ...env, NODE_ENV: 'development' };
  const parentIdentityPromise = process.platform === 'win32'
    ? readWindowsProcessIdentity(process.pid).catch(() => undefined)
    : Promise.resolve(undefined);

  async function portIsAvailable() {
    const result = await runQuietNodeTool(root, 'scripts/development/kill-dev-ports.mjs', ['--check', `--port=${port}`], childEnv, 8_000);
    return result.ok;
  }

  async function verifyAuthTarget() {
    if (process.platform === 'win32' && !await parentIdentityPromise) throw safeError('AUTH_PROCESS_OWNERSHIP_UNVERIFIED');
    const target = await runQuietNodeTool(root, 'scripts/assert-development-env.mjs', ['--service', 'auth', '--connect'], childEnv, 20_000);
    if (!target.ok) throw safeError('AUTH_TARGET_UNVERIFIED');
    if (!await portIsAvailable()) throw safeError('AUTH_PORT_IN_USE');
  }

  function spawnAuth() {
    const child = spawn(command, args, {
      cwd,
      env: childEnv,
      stdio: 'inherit',
      windowsHide: true,
      detached: process.platform !== 'win32',
      shell: process.platform === 'win32' && /\.(?:cmd|bat)$/iu.test(command),
    });
    const state = {
      rootPid: child.pid,
      parentPid: process.pid,
      parentIdentity: undefined,
      parentIdentityPromise,
      rootIdentity: undefined,
      records: new Map(),
      lastRows: [],
      lastSnapshotFailed: false,
      lastSnapshotCode: undefined,
      spawnErrorCode: undefined,
      capturePromise: undefined,
      tracker: undefined,
      stopped: false,
    };
    runtimeByChild.set(child, state);
    child.on('error', (error) => {
      state.spawnErrorCode = typeof error?.code === 'string' ? error.code : 'AUTH_PROCESS_START_FAILED';
    });
    child.once('spawn', () => { void captureOwnedProcesses(state); });
    state.tracker = setInterval(() => { void captureOwnedProcesses(state); }, PROCESS_POLL_MS);
    state.tracker.unref?.();
    return child;
  }

  async function probeLiveness() {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/livez`, { signal: AbortSignal.timeout(2_000) });
      const isLive = response.status >= 200 && response.status < 300;
      await response.body?.cancel();
      return isLive;
    } catch {
      return false;
    }
  }

  async function waitForProcessExit(child) {
    const state = runtimeByChild.get(child);
    if (!child?.pid || child.exitCode !== null || child.signalCode !== null || state?.spawnErrorCode) return;
    await new Promise((resolve, reject) => {
      let timer;
      const finish = () => { clearTimeout(timer); child.off('exit', finish); child.off('close', finish); resolve(); };
      child.once('exit', finish);
      child.once('close', finish);
      timer = setTimeout(() => {
        child.off('exit', finish);
        child.off('close', finish);
        reject(safeError('AUTH_ROOT_EXIT_TIMEOUT'));
      }, SHUTDOWN_TIMEOUT_MS);
      timer.unref?.();
      if (child.exitCode !== null || child.signalCode !== null) finish();
    });
  }

  async function stopOwnedTree(child, signal = 'SIGTERM') {
    const state = runtimeByChild.get(child);
    if (!state) throw safeError('AUTH_PROCESS_OWNERSHIP_UNVERIFIED');
    if (state.stopped) return;
    if (state.spawnErrorCode && !child.pid) {
      state.stopped = true;
      clearInterval(state.tracker);
      return;
    }
    const startedAt = Date.now();
    while (Date.now() - startedAt < SHUTDOWN_TIMEOUT_MS) {
      const active = await captureOwnedProcesses(state);
      if (state.lastSnapshotFailed || state.ownershipAmbiguous) throw safeError('AUTH_PROCESS_OWNERSHIP_UNCERTAIN');
      if (child.pid && !state.rootIdentity) throw safeError('AUTH_PROCESS_ROOT_IDENTITY_UNVERIFIED');
      if (active.length === 0 && (child.exitCode !== null || child.signalCode !== null || !child.pid)) {
        state.stopped = true;
        clearInterval(state.tracker);
        return;
      }

      if (process.platform === 'win32') {
        const targets = [...active].sort((left, right) => right.depth - left.depth);
        let results;
        try { results = await terminateWindowsExact(targets); }
        catch { throw safeError('AUTH_PROCESS_TREE_STOP_FAILED'); }
        if (results.some((result) => ['identity-mismatch', 'query-failed', 'terminate-failed'].includes(result.status))) {
          throw safeError('AUTH_PROCESS_OWNERSHIP_UNCERTAIN');
        }
      } else {
        const elapsed = Date.now() - startedAt;
        const requestedSignal = elapsed < SHUTDOWN_GRACE_MS ? signal : 'SIGKILL';
        let failures;
        try { failures = await signalUnixExact(active, requestedSignal); }
        catch { throw safeError('AUTH_PROCESS_TREE_STOP_FAILED'); }
        if (failures.length > 0) throw safeError('AUTH_PROCESS_TREE_STOP_FAILED');
      }
      await delay(150);
    }
    throw safeError('AUTH_PROCESS_TREE_EXIT_TIMEOUT');
  }

  async function waitForPortRelease() {
    const deadline = Date.now() + 5_000;
    do {
      if (await portIsAvailable()) return true;
      await delay(250);
    } while (Date.now() < deadline);
    return false;
  }

  return { spawnAuth, probeLiveness, verifyAuthTarget, stopOwnedTree, waitForProcessExit, waitForPortRelease };
}
