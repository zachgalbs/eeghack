// MapLibre runs its map work in a separate worker file that the bundler doesn't copy, so serve it from public/.
const fs = require("fs");
const path = require("path");
const from = path.join(__dirname, "../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const to = path.join(__dirname, "../public/maplibre-gl-worker.mjs");
// public/ holds nothing tracked, so a fresh clone doesn't have it.
fs.mkdirSync(path.dirname(to), { recursive: true });
fs.copyFileSync(from, to);
