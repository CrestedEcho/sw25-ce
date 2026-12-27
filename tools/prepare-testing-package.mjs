#!/usr/bin/env node
/**
 * Package a parallel-install Foundry system from canonical CE source.
 * The testing source branch keeps normal CE identifiers so changes can be promoted
 * to stable without undoing namespace changes. Only an isolated staging tree is
 * transformed; tests run against those transformed runtime files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [destination, version] = process.argv.slice(2);
if (!destination || !/^3\.0\.0-testing\.[1-9]\d*$/.test(version ?? '')) {
  throw new Error('Usage: node tools/prepare-testing-package.mjs NEW_STAGING_DIR 3.0.0-testing.N');
}
const stage=path.resolve(destination);
if (fs.existsSync(stage) || stage === root) throw new Error('Choose a new staging directory');
const id='sw25-ce-test';
const base='https://github.com/CrestedEcho/sw25-ce';
const channel='https://raw.githubusercontent.com/CrestedEcho/sw25-ce/refs/heads/testing-manifest/system.json';
const tag='testing-v'+version;
const dirs=['assets','css','fonts','lang','module','templates','pack-src','tests'];
const files=['template.json','LICENSE.txt','README.md','CHANGELOG.md','CREDITS.md'];
// Keep longer asset names, CSS class names and external project names unchanged.
// Match exact tokens including flags.sw25-ce.*, Compendium.sw25-ce.*,
// systems/sw25-ce/, and system.sw25-ce. Avoid changing external repository URLs.
const aliases=[
  [/(?<![\w-])sw25-ce(?![\w-])/g, id],
  [/(?<![\w-])sw25-compendium(?![\w-])/g, 'sw25-compendium-test']
];
const extensions=new Set(['.mjs','.js','.json','.css','.hbs','.html','.svg','.txt','.md','.yaml','.yml']);
function transform(text){
  // Existing source links to the stable GitHub repository remain valid.
  const marker='__SW25_CE_REPOSITORY_URL__';
  let output=text.replaceAll(base,marker);
  for(const [re,to] of aliases)output=output.replace(re,to);
  return output.replaceAll(marker,base);
}
function walk(dir){
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
    const p=path.join(dir,ent.name);
    if(ent.isDirectory())walk(p);
    else if(ent.isFile()&&extensions.has(path.extname(ent.name))) {
      const src=fs.readFileSync(p,'utf8'), dst=transform(src);
      if(dst!==src)fs.writeFileSync(p,dst);
    }
  }
}
fs.mkdirSync(stage,{recursive:true});
for(const dir of dirs)fs.cpSync(path.join(root,dir),path.join(stage,dir),{recursive:true});
for(const file of files)fs.copyFileSync(path.join(root,file),path.join(stage,file));
for(const dir of dirs)walk(path.join(stage,dir));
const templatePath=path.join(stage,'template.json');
fs.writeFileSync(templatePath,transform(fs.readFileSync(templatePath,'utf8')));
fs.mkdirSync(path.join(stage,'tools'));
for(const file of fs.readdirSync(path.join(root,'tools')).filter(n=>n.endsWith('.mjs')&&n!=='prepare-testing-package.mjs')){
  const text=fs.readFileSync(path.join(root,'tools',file),'utf8');
  fs.writeFileSync(path.join(stage,'tools',file),transform(text));
}
const deps=path.join(root,'tools','node_modules');
if(fs.existsSync(deps))fs.symlinkSync(deps,path.join(stage,'tools','node_modules'),'dir');
const manifest=JSON.parse(transform(fs.readFileSync(path.join(root,'system.json'),'utf8')));
manifest.id=id;
manifest.title='Sword World 2.5 (CE Testing)';
manifest.description='EXPERIMENTAL testing channel for CE. Install only for separate test worlds. Not a stable update.';
manifest.version=version;
manifest.url=base;
manifest.manifest=channel;
manifest.download=base+'/releases/download/'+tag+'/sw25-ce-test.zip';
// Compile only the checked-in pack sources, not prebuilt packs with old metadata.
manifest.packs=manifest.packs.filter(p=>fs.existsSync(path.join(stage,'pack-src',path.basename(p.path))));
for(const pack of manifest.packs) if(pack.system)pack.system=id;
fs.writeFileSync(path.join(stage,'system.json'),JSON.stringify(manifest,null,2)+'\n');
const notice = '# CE Testing — isolated preview\n\nSystem ID: `sw25-ce-test`. This is a parallel-install testing channel, not an update for stable `sw25-ce`. Create a new test world selecting Sword World 2.5 (CE Testing). Use matching CE Testing companion modules where available. Never point a production world at this system or change its system ID.\n\nThe testing source builds retain the same mechanics as the corresponding source branch with distinct package, flag, socket, asset and compendium namespaces. A copied stable Actor/Item document may need conversion of its flags and UUID references before importing.\n\nCanonical project: '+base+'\n';
fs.writeFileSync(path.join(stage,'README.md'),notice);
console.log('Prepared '+id+' '+version+' in '+stage+'; '+manifest.packs.length+' declared source packs.');
