// Writes the version and the import maps of index.html and taiwan.html from the files under src. Usage: node scripts/maps.mjs 2.0.38
import fs from 'node:fs';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('usage: node scripts/maps.mjs X.Y.Z');
const root = new URL('../', import.meta.url);
const files = fs.readdirSync(new URL('src/', root), { recursive: true }).map((f) => `./src/${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.js')).sort();
for (const page of ['index.html', 'taiwan.html']) {
  const url = new URL(page, root);
  const imports = { three: 'https://esm.sh/three@0.170.0', 'cannon-es': 'https://esm.sh/cannon-es@0.20.0' };
  for (const f of files) imports[f] = `${f}?v=${version}`;
  const json = JSON.stringify({ imports }, null, 2).replace(/^/gm, '      ');
  fs.writeFileSync(url, fs.readFileSync(url, 'utf8')
    .replace(/(<script type="importmap">\n)[\s\S]*?(\n\s*<\/script>)/, (_, a, b) => a + json + b)
    .replace(/\?v=[\d.]+/g, `?v=${version}`)
    .replace(/(class="version(?:-text)?"[^>]*>v)[\d.]+/g, `$1${version}`));
}
