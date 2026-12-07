// The whole test routine in one command (run every morning by a scheduled Claude session and
// before every release). Runs each check, prints a summary, exit code 1 if anything failed.
// Run: node tools/test-all.mjs [--quick]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const quick = process.argv.includes('--quick');
const CHECKS = [
  ['Linie-Regeln', 'tools/sim/rules-check.cjs', []],
  ['Meldungen übers Netz richtig bewertet', 'tools/sim/sim-calls.cjs', [quick ? '60' : '300']],
  ['Spielablauf unter Chaos (Bingo beendet, nichts hängt)', 'tools/sim/sim-flow.cjs', [quick ? '8' : '30']],
  ['16 Spieler, feste Regeln', 'tools/sim/sim-human.cjs', [quick ? '60' : '300']],
  ['Leistung auf schwachem Fernseher (Musik, Animationen)', 'tools/sim/perf-check.cjs', ['0.35', quick ? '6' : '14']],
];
const results = [];
for (const [name, file, args] of CHECKS) {
  const t = Date.now();
  console.log(`\n=== ${name} (${file}) ===`);
  const r = spawnSync(process.execPath, [file, ...args], { cwd: ROOT, encoding: 'utf8', timeout: 15 * 60000 });
  process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
  results.push({ name, ok: r.status === 0, s: Math.round((Date.now() - t) / 1000) });
}
console.log('\n=== ZUSAMMENFASSUNG ===');
results.forEach(x => console.log(`${x.ok ? 'ok    ' : 'FEHLER'} ${x.name} (${x.s} s)`));
const failed = results.filter(x => !x.ok).length;
console.log(failed ? `\n${failed} von ${results.length} Prüfungen fehlgeschlagen.` : '\nAlles ok.');
process.exit(failed ? 1 : 0);
