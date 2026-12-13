// MapLibre runs its map work in a separate worker file that the bundler doesn't copy, so serve it from public/.
const fs = require("fs");
const path = require("path");
const from = path.join(__dirname, "../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
fs.copyFileSync(from, path.join(__dirname, "../public/maplibre-gl-worker.mjs"));
