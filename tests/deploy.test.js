import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('index.html');
const imports = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const sources = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true })
  .map((f) => `./src/${f.split(path.sep).join('/')}`)
  .filter((f) => f.endsWith('.js'))
  .sort();
const local = Object.entries(imports).filter(([, to]) => !to.startsWith('https://'));
const mainVersion = html.match(/src="\.\/main\.js\?v=([^"]+)"/)?.[1];

test('the import map lists every module under src', () => {
  assert.deepEqual(local.map(([from]) => from).sort(), sources);
});

test('the Taiwan page maps the same modules at the same version', () => {
  const page = read('taiwan.html');
  assert.deepEqual(JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports, imports);
  assert.equal(page.match(/src="\.\/taiwan\.js\?v=([^"]+)"/)?.[1], mainVersion);
  assert.equal(page.match(/href="\.\/taiwan\.css\?v=([^"]+)"/)?.[1], mainVersion);
  for (const [, url] of page.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(url.startsWith('./') || url.startsWith('data:'), url);
  assert.ok(page.includes('href="./index.html"') && html.includes('href="./taiwan.html"'), 'the two modes link to each other');
});

test('modules, main.js and style.css carry one version', () => {
  assert.ok(mainVersion);
  assert.equal(html.match(/href="\.\/style\.css\?v=([^"]+)"/)?.[1], mainVersion);
  for (const [from, to] of local) assert.equal(to, `${from}?v=${mainVersion}`);
});

test('the signs of both modes and the menu show the version', () => {
  assert.match(read('src/version.js'), /import\.meta\.url/);
  for (const file of ['src/scene/cabinet.js', 'src/taiwan/art.js']) assert.match(read(file), /\$\{VERSION\}/, file);
  assert.equal(html.match(/data-testid="app-version"[^>]*>v([^<]+)</)?.[1], mainVersion);
});

test('paths stay relative, so the site works under a subpath', () => {
  for (const [, url] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    assert.ok(url.startsWith('./') || url.startsWith('data:'), url);
  }
});

test('module imports are relative, unversioned and mapped', () => {
  for (const file of ['./main.js', './taiwan.js', ...sources]) {
    const specifiers = [...read(file).matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)];
    for (const [, spec] of specifiers) {
      if (spec in imports && !spec.startsWith('.')) continue;
      assert.match(spec, /^\.{1,2}\/[^?]+\.js$/, `${file} imports ${spec}`);
      const target = `./${path.posix.join(path.posix.dirname(file), spec)}`;
      assert.ok(target in imports, `${file} imports unmapped ${target}`);
    }
  }
});

test('the aim marker is off until the player turns it on', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(await read('src/scene.js'), /let aimMarkerOn = false/);
  assert.match(await read('main.js'), /getItem\(AIM_MARKER_KEY\) === 'on'/);
  assert.match(await read('index.html'), /id="btn-aim-marker"[^>]*>Aim marker: Off</);
});

test('the two-claw option is hidden for now', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="field" hidden>\s*<h3 class="field-label">Claw<\/h3>/);
});

test('the camera moves in while the claw drops, grabs and lifts', async () => {
  const { readFile } = await import('node:fs/promises');
  const scene = await readFile(new URL('../src/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /closeUp = machineState === STATES\.DROPPING \|\| machineState === STATES\.GRABBING \|\| machineState === STATES\.LIFTING/);
});
