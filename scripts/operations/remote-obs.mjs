import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { connect, createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
const control = process.platform === 'win32' ? '\\\\.\\pipe\\nexedu-remote-obs' : '/tmp/nexedu-remote-obs-' + process.getuid() + '.sock';
const services = ['jaeger', 'otel-collector', 'prometheus', 'grafana'];
const key = process.env.NEXEDU_OBS_PEM || 'F:/.ssh/nexedu-key.pem';
const host = process.env.NEXEDU_OBS_HOST || 'ubuntu@18.138.192.27';

function compose(...args) {
  const endpoint = execFileSync('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { encoding: 'utf8' });
  if (process.env.DOCKER_HOST || !/^(npipe|unix):/.test(endpoint)) throw Error('Local Docker required');
  execFileSync('docker', ['compose', '-p', 'nexedu', '-f', 'docker-compose.yml', '-f', 'observability/remote.yml',
    ...args, ...services], { stdio: 'inherit' });
}

function command(action) {
  return new Promise((resolve, reject) => {
    const pipe = connect(control, () => pipe.write(action));
    pipe.setTimeout(15000, () => pipe.destroy(Error('Supervisor timeout')));
    pipe.on('error', (e) => ['ENOENT', 'ECONNREFUSED'].includes(e.code) ? resolve(null) : reject(e));
    pipe.once('data', (data) => resolve(data.toString()));
  });
}

async function supervise() {
  let stopping = false;
  let ssh;
  let online = false;
  const server = createServer((pipe) => {
    pipe.on('error', () => {});
    pipe.setTimeout(15000, () => pipe.destroy());
    pipe.once('data', (data) => {
      if (data.toString() === 'stop') {
        stopping = true;
        ssh?.stdin.end();
        const current = ssh;
        if (current) setTimeout(() => { if (ssh === current) current.kill(); }, 5000).unref();
        if (ssh) ssh.once('close', () => pipe.end('stopped'));
        else pipe.end('stopped');
      } else pipe.end(online ? 'online' : 'connecting');
    });
  });
  server.listen(control);
  await new Promise((resolve) => server.once('listening', resolve));
  while (!stopping) {
    // Unique names survive an unclean SSH disconnect. Atomic replacement prevents
    // stale sessions from unlinking the next session's endpoints.
    const id = randomUUID();
    const args = ['-T', '-F', 'none', '-i', key, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes',
      '-o', 'StrictHostKeyChecking=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=8',
      '-o', 'ServerAliveInterval=5', '-o', 'ServerAliveCountMax=2'];
    const commands = ['set -eu', 'cd /opt/nexedu/obs', 'exec 9>.lock', 'flock 9'];
    for (const [name, port] of [['ingest/otlp', 14318], ['read/prom', 19090]]) {
      const tmp = name + '-' + id;
      args.push('-R', '/opt/nexedu/obs/' + tmp + ':127.0.0.1:' + port);
      commands.push('test -S ' + tmp, 'chmod 600 ' + tmp, 'mv -Tf ' + tmp + ' ' + name + '.sock');
    }
    commands.push('a=$(stat -c %i ingest/otlp.sock)', 'b=$(stat -c %i read/prom.sock)',
      'flock -u 9', 'echo ready', 'cat >/dev/null', 'flock 9',
      '[ "$(stat -c %i ingest/otlp.sock)" != "$a" ] || unlink ingest/otlp.sock',
      '[ "$(stat -c %i read/prom.sock)" != "$b" ] || unlink read/prom.sock');
    args.push(host, commands.join('; '));
    ssh = spawn('ssh', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    ssh.on('error', () => { online = false; });
    ssh.stdin.on('error', () => {});
    ssh.stdout.on('data', (chunk) => {
      if (chunk.toString().trim() === 'ready') {
        online = true;
        if (process.connected) process.send?.('online');
      }
    });
    await new Promise((resolve) => ssh.once('close', resolve));
    ssh = undefined;
    online = false;
    if (!stopping) await sleep(3000);
  }
  server.close();
}

if (process.argv[2] === 'supervise') {
  await supervise();
} else if (process.argv[2] === 'stop') {
  try {
    const result = await command('stop');
    if (result && result !== 'stopped') throw Error('Could not stop OBS tunnel');
  } finally {
    compose('stop');
  }
} else if (process.argv[2] === 'start') {
  if (!/^[\w.-]+@[\w.-]+$/.test(host) || host.startsWith('-')) throw Error('Invalid SSH target');
  compose('up', '-d', '--no-deps', '--wait', '--wait-timeout', '180');
  const status = await command('status');
  if (status === 'connecting') throw Error('Tunnel reconnecting. Check SSH and VPS activation.');
  if (status) console.log('OBS tunnel ' + status);
  else {
    const daemon = spawn(process.execPath, [process.argv[1], 'supervise'], {
      detached: true, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const ready = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 15000);
      daemon.once('message', () => { clearTimeout(timer); resolve(true); });
    });
    if (daemon.connected) daemon.disconnect();
    daemon.unref();
    if (!ready) throw Error('Tunnel offline. Check SSH key, known_hosts and activation. Supervisor retries until obs:stop.');
    console.log('OBS tunnel online');
  }
} else throw Error('Expected start or stop');
