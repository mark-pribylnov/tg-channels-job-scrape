// Node 22's test runner intermittently fails to deserialize child-process test events
// ("Unable to deserialize cloned data due to invalid or unsupported version") when test
// files run with the default isolation. Running them in one process is stable on Node 22.
// Node 23 renamed the flag and a full-suite run with it is not reliable, so keep the
// default isolation there.
import { spawnSync } from 'node:child_process';

const major = Number(process.versions.node.split('.')[0]);
const args = [];
if (major < 23) args.push('--experimental-test-isolation=none');
args.push('--test', 'tests/*.test.mjs');

const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
