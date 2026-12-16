const defaults = require("./transfer-defaults.json");
const BYTES_PER_MB = 1_000_000;
const maxBytes = defaults.maxBytesMb * BYTES_PER_MB;
module.exports = { ...defaults, BYTES_PER_MB, maxBytes };
