// El fichero de entrada es el resultado del lector Vue, nunca un archivo CAD, y no se inicia Spring.
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

assert(process.argv[2], 'Indicar la raíz local del Back como argumento');
const back = resolve(process.argv[2]);
const lab = dirname(fileURLToPath(import.meta.url));
const input = JSON.parse(readFileSync(join(lab, 'salida', 'preview.json'), 'utf8'));
const src = join(back, 'src/main/java');
const sources = readdirSync(src, { recursive:true }).filter(name => name.endsWith('ManufacturingImportAnalysis.java'));
assert.equal(sources.length, 1);
const analyzer = join(src, sources[0]);
const pkg = readFileSync(analyzer,'utf8').match(/^package ([a-z.]+);/m)[1];
const dir = mkdtempSync(join(tmpdir(), 'kiwi-cad-lab-'));
try {
  const values = [];
  for (const [sheet, rows] of Object.entries(input.sheets)) {
    for (const {row, data, issues} of rows) {
      assert(!issues.length);
      for (const [k,v] of Object.entries(data)) {
        const fields = [sheet, String(row), k, v];
        assert(fields.every(field => !/[\r\n\t]/.test(field)));
        values.push(fields.join('\t'));
      }
    }
  }
  writeFileSync(join(dir,'input.tsv'), values.join('\n'));
  const java = readFileSync(join(lab,'Validar.java.in'),'utf8').replaceAll('LAB_PACKAGE',pkg);
  writeFileSync(join(dir, 'Validar.java'), java);
  const bin = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin') : '';
  const classes = join(back,'target/classes');
  const run = (tool, args) => execFileSync(join(bin, tool), args, { cwd:dir, encoding:'utf8', stdio:['ignore','pipe','inherit'] });
  run('javac', ['-encoding','UTF-8','-proc:none','-d',dir,'-cp',classes,analyzer,join(dirname(analyzer),'ManufacturingBomRules.java'),'Validar.java']);
  const out = run('java',['-Dfile.encoding=UTF-8','-cp',dir + (process.platform === 'win32' ? ';' : ':') + classes,'Validar']);
  console.log(out);
  writeFileSync(join(lab,'salida','analisis-java.txt'), out);
} finally {
  rmSync(dir, { recursive:true, force:true });
}
