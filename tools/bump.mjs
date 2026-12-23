// Raises the app version in both places, so installed copies pick up a release. Run before pushing any change to app/.
import { readFileSync, writeFileSync } from 'node:fs';
for (const [f, re] of [['sw.js', /(cellar-v)(\d+)/], ['js/logic.js', /(APP_VERSION = )(\d+)/]]) {
  const p = new URL('../app/' + f, import.meta.url);
  writeFileSync(p, readFileSync(p, 'utf8').replace(re, (_, a, n) => a + (+n + 1)));
}
