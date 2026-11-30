import { execSync } from 'node:child_process';
import { resolveTargetBrowser } from '../build.target.mjs';

const arg = process.argv[2] || process.env.TARGET_BROWSER || 'chrome';
const targets = arg === 'all' ? ['chrome', 'edge', 'firefox'] : [resolveTargetBrowser(arg)];

function run(command, env) {
  execSync(command, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

// Run TypeScript check once before building targets
run('npx tsc --noEmit', {});

for (const target of targets) {
  console.log(`\n=== Building Assignable for ${target.toUpperCase()} ===`);
  const env = { TARGET_BROWSER: target };
  run('npx vite build', env);
  run('npx vite build --config vite.content.config.ts', env);
}
