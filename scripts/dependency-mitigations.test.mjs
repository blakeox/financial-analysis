import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const thinkDirectory = realpathSync(
  new URL('../workers/api/node_modules/@cloudflare/think', import.meta.url)
);
const think = createRequire(join(thinkDirectory, 'package.json'));
const bash = createRequire(think.resolve('just-bash'));

test('the installed transitive formatter uses bounded precision', () => {
  const { sprintf } = bash('sprintf-js');
  assert.equal(sprintf('%.999f', 1), `1.${'0'.repeat(100)}`);
  assert.equal(sprintf('%.0g', 1.25), '1');
});

test('the existing Bash consumer retains normal output and handles invalid input', async () => {
  const { Bash } = await import(pathToFileURL(think.resolve('just-bash')).href);
  const shell = new Bash();
  const normal = await shell.exec("printf '%.2f' 1.25");
  assert.equal(normal.stdout, '1.25');
  assert.equal(normal.exitCode, 0);
  // Bash's own formatter rejects invalid precision with a bounded command error.
  // It must not abort the interpreter or break a subsequent valid command.
  const invalid = await shell.exec("printf '%.999f' 1.25");
  assert.equal(invalid.exitCode, 1);
  assert.ok(invalid.stderr.length < 200);
  const recovered = await shell.exec("printf '%s' healthy");
  assert.equal(recovered.exitCode, 0);
  assert.equal(recovered.stdout, 'healthy');
});

test('Astro uses the patched SVG selector stack without losing style semantics', () => {
  const webRequire = createRequire(new URL('../apps/web/package.json', import.meta.url));
  const astroRequire = createRequire(webRequire.resolve('astro/package.json'));
  const { optimize } = astroRequire('svgo');
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">
    <style>
      g > rect.a {fill:red}
      #b + circle {stroke:blue}
      rect.hidden + circle {stroke:purple}
      .a[width="10"] {opacity:.5}
      g > rect:nth-child(2) {stroke-width:2}
      .item:not(.hidden){stroke:green}
    </style>
    <defs><linearGradient id="grad"><stop offset="0" stop-color="#abc"/></linearGradient></defs>
    <g><rect class="a item" id="b" width="10" height="12"/>
      <rect class="a hidden" width="20" height="10"/>
      <circle cx="50" cy="10" r="5"/></g>
    <g><circle class="item" cx="70" cy="10" r="6" fill="url(#grad)"/></g>
  </svg>`;

  const { data } = optimize(source, {
    plugins: [{ name: 'inlineStyles', params: { onlyMatchedOnce: false } }],
  });
  assert.ok(
    data.includes('id="b" width="10" height="12" style="fill:red;opacity:.5;stroke:green"')
  );
  assert.ok(data.includes('class="hidden" width="20" height="10" style="fill:red;stroke-width:2"'));
  assert.ok(data.includes('fill="url(#grad)" style="stroke:green"'));
  assert.ok(data.includes('cx="50" cy="10" r="5" style="stroke:purple"'));
  // The adjacent selector has no match; it must not be incorrectly inlined.
  assert.ok(data.includes('#b+circle{stroke:blue}'));
});
