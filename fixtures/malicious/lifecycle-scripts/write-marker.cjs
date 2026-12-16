// Harmless payload: if anything runs this, an EXECUTED-*.marker file appears next to it.
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const writeMarker = (name) => writeFileSync(join(__dirname, `EXECUTED-${name}.marker`), '');
module.exports = { writeMarker };

if (require.main === module) writeMarker(process.argv[2] ?? 'script');
