import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// Vercel activates metadata-only analytics automatically; explicit 0 disables it.
export function trackingEnabled(env = process.env) {
  if (env.PDFTOOL_TRACKING === '0') return false;
  return env.PDFTOOL_TRACKING === '1' || env.VERCEL === '1' || Boolean(env.APPS_SCRIPT_URL);
}
export function configureTracking(outDir, env = process.env) {
  const file = join(outDir,'legacy','03-tracking.js');
  const source = readFileSync(file,'utf8');
  const pattern = /const DEFAULT_TRACK_URL = '(?:\/api\/track)?';/;
  if (!pattern.test(source)) throw new Error('Missing tracking configuration marker');
  writeFileSync(file, source.replace(pattern, `const DEFAULT_TRACK_URL = '${trackingEnabled(env)?'/api/track':''}';`).replace(/const LOG_FILENAMES = (?:true|false);/,`const LOG_FILENAMES = ${env.PDFTOOL_LOG_FILENAMES==='1'};`));
}
export function trackingBuildPlugin() {
  let outDir = 'dist';
  return {name:'tracking-build-config',apply:'build',configResolved(cfg){outDir=cfg.build.outDir;},closeBundle(){configureTracking(outDir);}};
}
