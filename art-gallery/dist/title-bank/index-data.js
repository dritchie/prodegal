async function read(file,format){
 const response=await fetch(new URL(file,import.meta.url));
 if(!response.ok)throw Error('Could not load title index '+file);
 return response[format]();
}
export async function loadIndex(cpu=false,withFeatures=false){
 const bank=await read(cpu?'cpu-bank-vectors.json':'bank-vectors.json','json');
 const [base,extra,features]=await Promise.all([
  read(bank.embeddingFile,'arrayBuffer'),
  read(cpu?'additional-fp32.f32':'additional-fp16.f32','arrayBuffer'),
  withFeatures?read('additional-features.json','json'):null
 ]);
 const dim=bank.dimension;
 if(bank.rows.length!==1000||base.byteLength!==1000*dim*4||extra.byteLength!==3000*dim*4||
    (withFeatures&&features.length!==3000))throw Error('Invalid title index size.');
 const existing=new Float32Array(base),added=new Float32Array(extra);
 for(const row of bank.rows)row.embedding=existing.subarray(row.embeddingOffset,row.embeddingOffset+dim);
 for(let i=0;i<3000;i++){
  bank.rows.push({seed:831001+i,embedding:added.subarray(i*dim,(i+1)*dim),features:features?.[i]});
 }
 return bank;
}
