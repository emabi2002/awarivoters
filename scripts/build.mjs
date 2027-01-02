import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const destination = join(process.cwd(), 'dist');
await mkdir(join(destination, 'assets'), { recursive: true });
await mkdir(join(destination, 'icons'), { recursive: true });
await mkdir(join(destination, 'data'), { recursive: true });
for (const name of ['main.js','history.js','access.js','field.js','atlas.js','api.js','modules.js','drafts.js','config.js','geography.js','styles.css']) {
  await cp(join('app', name), join(destination, name));
}
await cp(join('app','data','png-geolist.json'), join(destination,'data','png-geolist.json'));
await cp(join('app','data','README.md'), join(destination,'data','README.md'));
for(let i=0;i<22;i++)await cp(join('app','data','areas-'+i+'.json'),join(destination,'data','areas-'+i+'.json'));
const html = await readFile(join('app','index.html'), 'utf8');
await writeFile(join(destination, 'index.html'), html.replaceAll('../assets/', 'assets/'));
await cp(join('assets','awari-portrait-transparent.png'), join(destination,'assets','awari-portrait-transparent.png'));
for (const name of ['manifest.webmanifest', 'service-worker.js', '_headers']) {
  await cp(join('app', name), join(destination, name));
}
for (const size of [192, 512]) {
  await cp(join('app', 'icons', `awari-${size}.png`), join(destination, 'icons', `awari-${size}.png`));
}
console.log('Built Awari staging app in dist/');

// Give each released stylesheet a distinct URL, including on devices with an old worker.
const {createHash}=await import('node:crypto');
const css=await readFile(join(destination,'styles.css'));
const revision=createHash('sha256').update(css).digest('hex').slice(0,16);
const asset='styles-'+revision+'.css';
await writeFile(join(destination,asset),css);
for(const file of ['index.html','service-worker.js']){
 const path=join(destination,file);
 const src=await readFile(path,'utf8');
 await writeFile(path,src.replaceAll('styles.css',asset).replace('awari-shell-20270102-24','awari-shell-20270102-24-'+revision));
}
