import {mkdir,copyFile,readdir,rm,access,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
await rm(root+'dist',{recursive:true,force:true});
await mkdir(root+'dist/engine',{recursive:true});
for(const name of ['editor.js','parameter-schema.js','parameter-controls.js','index.html','style.css','app.js','graph.js','dataflow.js','preview.js','preview-cache.js','worker.js','examples.js','settings.js','splitter.js','inspector.js','inspector-controls.js','generator-controls.js','operation-help.js','layout.js','layout-worker.js','help.js','tooltips.js'])await copyFile(root+name,root+'dist/'+name);
await mkdir(root+'dist/icons',{recursive:true});
for(const name of await readdir(root+'icons'))if(name.endsWith('.svg'))await copyFile(root+'icons/'+name,root+'dist/icons/'+name);
// Use the gallery's actual engine, with no changes to its source or UI.
let engine=root+'../art-gallery/dist';
try{await access(engine);}catch{engine=root+'../dist';}
for(const name of await readdir(engine))if(name.endsWith('.js'))await copyFile(engine+'/'+name,root+'dist/engine/'+name);

await mkdir(root+'dist/vendor',{recursive:true});
for(const [source,target] of [['lib/elk.bundled.js','elk.bundled.js'],['LICENSE.md','elk-LICENSE.md']])await copyFile(root+'node_modules/elkjs/'+source,root+'dist/vendor/'+target);

await writeFile(root+'dist/graph.js',(await readFile(root+'graph.js','utf8')).replace('../art-gallery/dist/program-format.js','./engine/program-format.js').replace('../art-gallery/dist/operation-settings.js','./engine/operation-settings.js'));

await writeFile(root+'dist/generator-controls.js',(await readFile(root+'generator-controls.js','utf8')).replace('../art-gallery/dist/generator-settings.js?v=render-demand-1','./engine/generator-settings.js?v=render-demand-1'));

await writeFile(root+'dist/inspector-controls.js',(await readFile(root+'inspector-controls.js','utf8')).replace('../art-gallery/dist/operation-settings.js','./engine/operation-settings.js'));

for(const name of ['graph.js','dataflow.js','inspector.js','inspector-controls.js']){
 const path=root+'dist/'+name;await writeFile(path,(await readFile(path,'utf8')).replace('../art-gallery/dist/expression-types.js?v=render-demand-1','./engine/expression-types.js?v=render-demand-1'));
}

for(const name of ['graph.js','dataflow.js']){const p=root+'dist/'+name;await writeFile(p,(await readFile(p,'utf8')).replace('../art-gallery/dist/pattern-format.js','./engine/pattern-format.js'));}

{const p=root+'dist/graph.js';await writeFile(p,(await readFile(p,'utf8')).replace('../art-gallery/dist/hybrid-methods.js','./engine/hybrid-methods.js'));}

for(const name of ['editor.js','parameter-schema.js']){const p=root+'dist/'+name;await writeFile(p,(await readFile(p,'utf8')).replaceAll('../art-gallery/dist/','./engine/'));}
