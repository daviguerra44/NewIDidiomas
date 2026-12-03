const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const roots=['site','public','app'];
const extensions=new Set(['.html','.js','.ts','.tsx','.json']);
const feminine=/\b(?:a|da|na|pela|à|com a|para a|sobre a) ID\b|\b(?:Conheça|Conhecer|Encontre|Leve|Converse|Fale) a ID\b/giu;
const failures=[];
function walk(directory){
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    const location=path.join(directory,entry.name);
    if(entry.isDirectory())walk(location);
    else if(extensions.has(path.extname(entry.name))){
      const text=fs.readFileSync(location,'utf8');
      const matches=[...text.matchAll(feminine)].map(match=>match[0]);
      if(matches.length)failures.push(`${location}: ${matches.join(', ')}`);
    }
  }
}
roots.forEach(walk);
assert.deepEqual(failures,[],`ID deve ser tratado no masculino:\n${failures.join('\n')}`);
console.log('Brand grammar passed: ID is treated as masculine in user-facing source.');
