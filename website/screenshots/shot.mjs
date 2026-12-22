// Capture and annotate one feature in one go: node shot.mjs <feature> [capture options]
// Example (live, all three languages):
//   POPMUNDO_CHAR_ID=<id> POPMUNDO_HOST=<host> npm run shot -- call-all-friends --live
import { spawnSync } from 'child_process';

const args = process.argv.slice(2);
const run = (script, a) => {
  const r = spawnSync(process.execPath, [script, ...a], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run('capture.mjs', args);
// annotate only needs the feature, --lang and --shot
const keep = [];
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) keep.push(args[i]);
  else if (args[i] === '--lang' || args[i] === '--shot') keep.push(args[i], args[++i]);
}
run('annotate.mjs', keep);
