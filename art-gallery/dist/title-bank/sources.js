// Keep the original training corpus immutable. Join the two disjoint seed ranges at load time.
export async function loadSources(){
 const read=async name=>{
  const response=await fetch(new URL(name,import.meta.url));
  if(!response.ok)throw Error('Could not load the title database.');
  return response.json();
 };
 const [original,extra]=await Promise.all([read('titles.json'),read('additional-titles.json')]);
 const rows=original.rows.concat(extra);
 if(rows.length!==4000||rows.some((r,i)=>r.seed!==830001+i||r.titles.length!==16))throw Error('Incomplete title database.');
 return rows;
}
