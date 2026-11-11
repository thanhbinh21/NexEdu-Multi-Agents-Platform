const projectName = process.env.COMPOSE_PROJECT_NAME?.trim();
if (projectName && projectName !== 'nexedu') {
  process.stderr.write('[compose] COMPOSE_PROJECT_NAME must be nexedu.\n');
  process.exit(1);
}
