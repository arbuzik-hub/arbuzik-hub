import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const target = join(root, 'www');
const entries = ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js', 'src', 'icons'];

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const entry of entries) {
  cpSync(join(root, entry), join(target, entry), { recursive: true });
}
mkdirSync(join(target, 'vendor'), { recursive: true });
for (const file of ['three.module.js', 'three.core.js']) {
  cpSync(join(root, 'node_modules', 'three', 'build', file), join(target, 'vendor', file));
}
console.log('Prepared Capacitor web assets in www/.');
