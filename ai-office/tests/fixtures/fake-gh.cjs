// Stands in for `gh api` in tests: no network. Prints the fixture named on its command line, but only for the one
// path the collector is meant to ask for; any other request fails like a real error would.
const fs = require('node:fs');
const [fixture, request] = process.argv.slice(2);
if (fixture === '--fail') { process.stderr.write('HTTP 401: Bad credentials\n'); process.exit(1); }
if (request !== '/users/AliceLJY/events?per_page=100') { process.stderr.write('unexpected request\n'); process.exit(2); }
process.stdout.write(fs.readFileSync(fixture, 'utf8'));
