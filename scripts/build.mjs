import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const destination = join(process.cwd(), 'dist');
await mkdir(join(destination, 'assets'), { recursive: true });
for (const name of ['main.js','api.js','modules.js','drafts.js','config.js','styles.css']) {
  await cp(join('app', name), join(destination, name));
}
const html = await readFile(join('app','index.html'), 'utf8');
await writeFile(join(destination, 'index.html'), html.replaceAll('../assets/', 'assets/'));
await cp(join('assets','awari-portrait-transparent.png'), join(destination,'assets','awari-portrait-transparent.png'));
console.log('Built Awari staging app in dist/');
