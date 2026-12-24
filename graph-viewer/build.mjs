import {mkdir,copyFile,symlink,readdir,rm,access,readFile,writeFile} from 'node:fs/promises';
import {relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
let engine=root+'../art-gallery/dist';
try{await access(engine);}catch{engine=root+'../dist';}
const output=engine+'/graph-editor';
await rm(output,{recursive:true,force:true});
await mkdir(output+'/engine',{recursive:true});
for(const name of ['catalog.js','node-menu.js','field-types.js','diagnostics.js','connections.js','wiring.js','editor.js','parameter-schema.js','parameter-controls.js','index.html','style.css','app.js','graph.js','dataflow.js','shared-expressions.js','preview.js','preview-cache.js','worker.js','examples.js','settings.js','splitter.js','inspector.js','inspector-controls.js','generator-controls.js','operation-help.js','layout.js','layout-worker.js','help.js','tooltips.js'])await copyFile(root+name,output+'/'+name);
await mkdir(output+'/icons',{recursive:true});
for(const name of await readdir(root+'icons'))if(name.endsWith('.svg'))await copyFile(root+'icons/'+name,output+'/icons/'+name);
// Use the gallery's actual engine, with no changes to its source or UI.
for(const name of await readdir(engine))if(name.endsWith('.js'))await copyFile(engine+'/'+name,output+'/engine/'+name);

await mkdir(output+'/vendor',{recursive:true});
for(const [source,target] of [['lib/elk.bundled.js','elk.bundled.js'],['LICENSE.md','elk-LICENSE.md']])await copyFile(root+'node_modules/elkjs/'+source,output+'/vendor/'+target);

await writeFile(output+'/graph.js',(await readFile(root+'graph.js','utf8')).replace('../art-gallery/dist/program-format.js','./engine/program-format.js').replace('../art-gallery/dist/operation-settings.js','./engine/operation-settings.js'));

await writeFile(output+'/generator-controls.js',(await readFile(root+'generator-controls.js','utf8')).replace('../art-gallery/dist/generator-settings.js?v=warp-distance-1','./engine/generator-settings.js?v=warp-distance-1'));

await writeFile(output+'/inspector-controls.js',(await readFile(root+'inspector-controls.js','utf8')).replace('../art-gallery/dist/operation-settings.js','./engine/operation-settings.js'));

for(const name of ['graph.js','dataflow.js','inspector.js','inspector-controls.js']){
 const path=output+'/'+name;await writeFile(path,(await readFile(path,'utf8')).replace('../art-gallery/dist/expression-types.js?v=warp-distance-1','./engine/expression-types.js?v=warp-distance-1'));
}

for(const name of ['graph.js','dataflow.js']){const p=output+'/'+name;await writeFile(p,(await readFile(p,'utf8')).replace('../art-gallery/dist/pattern-format.js','./engine/pattern-format.js'));}

{const p=output+'/graph.js';await writeFile(p,(await readFile(p,'utf8')).replace('../art-gallery/dist/hybrid-methods.js','./engine/hybrid-methods.js'));}

for(const name of ['editor.js','parameter-schema.js']){const p=output+'/'+name;await writeFile(p,(await readFile(p,'utf8')).replaceAll('../art-gallery/dist/','./engine/'));}

// Local development and tests resolve the same build, rather than a second copy.
await rm(root+'dist',{recursive:true,force:true});
await symlink(relative(root,output),root+'dist','dir');
// Preserve old hosted links without shipping another editor implementation.
const alias=engine+'/graph-viewer';
await rm(alias,{recursive:true,force:true});
await mkdir(alias,{recursive:true});
await writeFile(alias+'/index.html',`<!doctype html><meta charset="utf-8"><title>Graph editor</title><script>location.replace('../graph-editor/'+location.search+location.hash)</script><a href="../graph-editor/">Open graph editor</a>`);
