#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SERVICES = ['ai', 'auth', 'catalog', 'learning', 'payment', 'platform'];

function isForwardMigration(value) {
  // This already-applied migration must retain its original Prisma ledger identity.
  return value === 'auth-service/202611280001_ai_access_grants'
    || /^(?:ai|auth|catalog|learning|payment|platform)-service\/\d{14}_[a-z0-9_]+$/.test(value);
}

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function ensureReleaseRoot(repositoryRoot, releaseRoot, create) {
  const root = fs.realpathSync(repositoryRoot);
  const requested = path.resolve(releaseRoot);
  if (!isWithin(root, requested)) throw new Error('Release output must be inside the repository.');

  let current = root;
  for (const segment of path.relative(root, requested).split(path.sep)) {
    current = path.join(current, segment);
    try {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Release output path must contain real directories only.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (!create) throw new Error('Schema release has not been packaged yet.');
      fs.mkdirSync(current);
    }
  }
  const resolved = fs.realpathSync(requested);
  if (!isWithin(root, resolved)) throw new Error('Release output resolves outside the repository.');
  return resolved;
}

function collectFiles(repositoryRoot, forwardMigrations) {
  const files = [];
  const expectedForwards = new Set(forwardMigrations);
  const includedForwards = new Set();
  const requireDirectory = (directory, label) => {
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(`${label} must be a regular directory.`);
  };
  const requireFile = (filePath, label) => {
    const stat = fs.lstatSync(filePath);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`${label} must be a regular file.`);
  };
  for (const service of SERVICES) {
    const serviceName = `${service}-service`;
    const serviceRoot = path.join(repositoryRoot, 'services', serviceName);
    const prismaRoot = path.join(repositoryRoot, 'services', serviceName, 'prisma');
    const schemaPath = path.join(prismaRoot, 'schema.prisma');
    const lockPath = path.join(prismaRoot, 'migrations', 'migration_lock.toml');
    try {
      requireDirectory(serviceRoot, serviceName);
      requireDirectory(prismaRoot, `${serviceName}/prisma`);
      requireDirectory(path.dirname(lockPath), `${serviceName}/migrations`);
      requireFile(schemaPath, `${serviceName}/schema.prisma`);
      requireFile(lockPath, `${serviceName}/migration_lock.toml`);
    } catch {
      throw new Error(`Missing Prisma schema or migration lock for ${serviceName}.`);
    }

    files.push(
      { owner: service, source: schemaPath, path: `${serviceName}/prisma/schema.prisma` },
      { owner: service, source: lockPath, path: `${serviceName}/prisma/migrations/migration_lock.toml` },
    );

    const migrationsRoot = path.dirname(lockPath);
    const entries = fs.readdirSync(migrationsRoot, { withFileTypes: true });
    if (entries.some(entry => entry.isSymbolicLink())) throw new Error(`${serviceName} migration tree contains a symbolic link.`);
    const directories = entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    if (!directories.includes('0_baseline')) throw new Error(`${serviceName} is missing its 0_baseline migration.`);
    if (entries.some(entry => !entry.isDirectory() && entry.name !== 'migration_lock.toml')) {
      throw new Error(`${serviceName} has unexpected files in its migration directory.`);
    }
    for (const migration of directories) {
      const allowlistKey = `${serviceName}/${migration}`;
      if (migration !== '0_baseline') {
        if (!isForwardMigration(allowlistKey) || !expectedForwards.has(allowlistKey)) {
          throw new Error(`${serviceName} migration ${migration} is not allowlisted for this release.`);
        }
        includedForwards.add(allowlistKey);
      }
      requireDirectory(path.join(migrationsRoot, migration), `${serviceName}/${migration}`);
      const sqlPath = path.join(migrationsRoot, migration, 'migration.sql');
      requireFile(sqlPath, `${serviceName}/${migration}/migration.sql`);
      files.push({
        owner: service,
        source: sqlPath,
        path: `${serviceName}/prisma/migrations/${migration}/migration.sql`,
      });
    }
  }

  const runtimeGrantRecipe = path.join(repositoryRoot, 'scripts', 'operations', 'release', 'runtime-role-grants.sql');
  try {
    requireFile(runtimeGrantRecipe, 'runtime-role-grants.sql');
  } catch {
    throw new Error('Missing runtime role grant recipe for the schema release.');
  }
  files.push({ owner: 'shared', source: runtimeGrantRecipe, path: 'runtime-role-grants.sql' });

  if (includedForwards.size !== expectedForwards.size) throw new Error('Forward-migration allowlist does not match the active owner migrations.');

  return files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)
    .map(file => ({ ...file, bytes: fs.readFileSync(file.source) }));
}

function verifyArtifact(directory, expectedFiles, manifestBytes) {
  const expected = new Map([
    ...expectedFiles.map(file => [file.path, file.bytes]),
    ['MANIFEST.json', manifestBytes],
  ]);
  const actual = [];
  function visit(current, relative = '') {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Existing schema release contains a symbolic link.');
      const entryRelative = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) visit(entryPath, entryRelative);
      else if (entry.isFile()) actual.push(entryRelative);
      else throw new Error('Existing schema release contains an unsupported filesystem entry.');
    }
  }
  visit(directory);
  if (actual.length !== expected.size || actual.some(file => !expected.has(file))) {
    throw new Error('Existing schema release contents do not match its manifest.');
  }
  for (const [file, bytes] of expected) {
    if (!fs.readFileSync(path.join(directory, file)).equals(bytes)) {
      throw new Error('Existing schema release contents do not match its manifest.');
    }
  }
}

function verifyStandaloneSchemaRelease(directory) {
  const root = fs.realpathSync(directory);
  const manifestBytes = fs.readFileSync(path.join(root, 'MANIFEST.json'));
  const sha256 = hash(manifestBytes);
  if (path.basename(root) !== `nexedu-schema-v1-${sha256}`) throw new Error('Schema release content address does not match its manifest.');
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (manifest.format !== 'nexedu-schema-release/v1' || JSON.stringify(manifest.owners) !== JSON.stringify(SERVICES)
    || !Array.isArray(manifest.files)) throw new Error('Unsupported schema release manifest.');
  const files = [];
  const seen = new Set();
  for (const entry of manifest.files) {
    if (!entry || !(SERVICES.includes(entry.owner) || (entry.owner === 'shared' && entry.path === 'runtime-role-grants.sql')) || typeof entry.path !== 'string' || seen.has(entry.path)
      || !/^(?:runtime-role-grants\.sql|(?:ai|auth|catalog|learning|payment|platform)-service\/prisma\/(?:schema\.prisma|migrations\/(?:migration_lock\.toml|(?:0_baseline|202611280001_ai_access_grants|\d{14}_[a-z0-9_]+)\/migration\.sql)))$/.test(entry.path)) {
      throw new Error('Schema release manifest contains an invalid file entry.');
    }
    if (entry.path !== 'runtime-role-grants.sql' && entry.owner !== entry.path.split('/')[0].replace(/-service$/, '')) {
      throw new Error('Schema release manifest owner does not match its file path.');
    }
    seen.add(entry.path);
    const source = path.join(root, ...entry.path.split('/'));
    const stat = fs.lstatSync(source);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Schema release contains an unsupported filesystem entry.');
    const bytes = fs.readFileSync(source);
    if (hash(bytes) !== entry.sha256) throw new Error('Schema release file checksum mismatch.');
    files.push({ path: entry.path, bytes });
  }
  const expectedOwners = new Set(SERVICES);
  for (const owner of expectedOwners) {
    for (const suffix of [`${owner}-service/prisma/schema.prisma`, `${owner}-service/prisma/migrations/migration_lock.toml`, `${owner}-service/prisma/migrations/0_baseline/migration.sql`]) {
      if (!seen.has(suffix)) throw new Error('Schema release is missing required owner schema files.');
    }
  }
  if (!seen.has('runtime-role-grants.sql')) throw new Error('Schema release is missing the runtime grant recipe.');
  verifyArtifact(root, files, manifestBytes);
  return { directory: root, manifest, sha256 };
}

function releaseSpec(repositoryRoot, forwardMigrations) {
  const root = fs.realpathSync(repositoryRoot);
  const files = collectFiles(root, forwardMigrations);
  const manifest = {
    format: 'nexedu-schema-release/v1',
    owners: SERVICES,
    files: files.map(({ owner, path: filePath, bytes }) => ({ owner, path: filePath, sha256: hash(bytes) })),
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  const sha256 = hash(manifestBytes);
  return { root, files, manifest, manifestBytes, sha256 };
}

function releaseDirectory(root, targetRoot, sha256) {
  const directory = path.join(targetRoot, `nexedu-schema-v1-${sha256}`);
  if (!isWithin(targetRoot, directory)) throw new Error('Invalid schema release directory.');
  return directory;
}

function createSchemaRelease(repositoryRoot, { releaseRoot = path.join(repositoryRoot, 'artifacts', 'release'), forwardMigrations = [] } = {}) {
  const { root, files, manifest, manifestBytes, sha256 } = releaseSpec(repositoryRoot, forwardMigrations);
  const targetRoot = ensureReleaseRoot(root, releaseRoot, true);
  const directory = releaseDirectory(root, targetRoot, sha256);

  try {
    const stat = fs.lstatSync(directory);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Existing schema release path is not a regular directory.');
    verifyArtifact(directory, files, manifestBytes);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const temporary = fs.mkdtempSync(path.join(targetRoot, '.nexedu-schema-release-'));
    try {
      for (const file of files) {
        const destination = path.join(temporary, file.path);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.writeFileSync(destination, file.bytes, { flag: 'wx' });
      }
      fs.writeFileSync(path.join(temporary, 'MANIFEST.json'), manifestBytes, { flag: 'wx' });
      try {
        fs.renameSync(temporary, directory);
      } catch (renameError) {
        if (!['EEXIST', 'ENOTEMPTY'].includes(renameError.code)) throw renameError;
        verifyArtifact(directory, files, manifestBytes);
      }
    } finally {
      if (fs.existsSync(temporary)) {
        const resolvedTemporary = fs.realpathSync(temporary);
        if (path.dirname(resolvedTemporary) !== targetRoot || !path.basename(resolvedTemporary).startsWith('.nexedu-schema-release-')) {
          throw new Error('Refusing to remove an unowned temporary release directory.');
        }
        fs.rmSync(resolvedTemporary, { recursive: true });
      }
    }
  }
  return { directory, manifest, sha256 };
}

function verifySchemaRelease(repositoryRoot, { releaseRoot = path.join(repositoryRoot, 'artifacts', 'release'), forwardMigrations = [] } = {}) {
  const { root, files, manifest, manifestBytes, sha256 } = releaseSpec(repositoryRoot, forwardMigrations);
  const targetRoot = ensureReleaseRoot(root, releaseRoot, false);
  const directory = releaseDirectory(root, targetRoot, sha256);
  const stat = fs.lstatSync(directory);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Schema release path is not a regular directory.');
  verifyArtifact(directory, files, manifestBytes);
  return { directory, manifest, sha256 };
}

export { createSchemaRelease, verifySchemaRelease, verifyStandaloneSchemaRelease };

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === pathToFileURL(scriptPath).href) {
  try {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const args = process.argv.slice(2);
    const forwardMigrations = args.filter(arg => arg.startsWith('--allow-forward=')).map(arg => arg.slice('--allow-forward='.length));
    const releaseRootArg = args.filter(arg => arg.startsWith('--release-root='));
    const verifyOnly = args.includes('--verify');
    if (args.some(arg => arg !== '--verify' && !arg.startsWith('--allow-forward=') && !arg.startsWith('--release-root='))
      || args.filter(arg => arg === '--verify').length > 1
      || releaseRootArg.length > 1 || releaseRootArg.some(arg => !arg.slice('--release-root='.length))
      || forwardMigrations.length !== new Set(forwardMigrations).size
      || forwardMigrations.some(value => !isForwardMigration(value))) {
      throw new Error('Usage: node scripts/operations/package-schema-release.mjs [--verify] [--release-root=<path>] [--allow-forward=<owner-service>/<timestamp_name> ...]');
    }
    const options = { forwardMigrations, ...(releaseRootArg.length ? { releaseRoot: path.resolve(root, releaseRootArg[0].slice('--release-root='.length)) } : {}) };
    const release = verifyOnly ? verifySchemaRelease(root, options) : createSchemaRelease(root, options);
    console.log(`schema_release=${path.relative(root, release.directory).split(path.sep).join('/')}`);
    console.log(`manifest_sha256=${release.sha256}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
