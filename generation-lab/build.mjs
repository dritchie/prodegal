import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
const here=new URL('.',import.meta.url),output=new URL('../art-gallery/dist/generation-lab/',here);
await mkdir(output,{recursive:true});
for(const name of ['index.html','style.css','app.js','lab-state.js','term-descriptions.js','palette-view.js']){
 const source=await readFile(new URL(name,here),'utf8');
 await writeFile(new URL(name,output),source.replaceAll('../art-gallery/dist/','../'));
}
console.log('Generation lab built at art-gallery/dist/generation-lab/ (shared gallery origin).');
