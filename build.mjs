import fs from 'node:fs';
fs.mkdirSync('dist', {recursive: true});
// 化學、生物筆記：notes/{chem,bio}/w*.md → src/{chem,bio}-notes.json
for (const sub of ['chem','bio']) { const dir = 'notes/'+sub, notes = {};
  for (const f of fs.readdirSync(dir).filter(f => /^w\d+\.md$/.test(f))) notes[f.match(/\d+/)[0]] = fs.readFileSync(dir+'/'+f, 'utf8');
  fs.writeFileSync('src/'+sub+'-notes.json', JSON.stringify(notes)); }
const files = [['/','index.html'],['/app.js','app.js'],['/xlsx.js','xlsx.js'],['/docx.js','docx.js'],['/style.css','style.css'],['/extra.json','extra.json'],['/bio.js','bio.js'],['/bio-data.json','bio-data.json'],['/chem.js','chem.js'],['/chem-data.json','chem-data.json'],['/chem-notes.json','chem-notes.json'],['/chem-quiz.json','chem-quiz.json'],['/bio-notes.json','bio-notes.json'],['/practice.html','practice.html'],['/practice.js','practice.js'],['/practice.css','practice.css']];
const manifest = '{"name": "後中醫", "short_name": "後中醫", "start_url": "/", "display": "standalone", "lang": "zh-Hant", "background_color": "#f5f1e8", "theme_color": "#f5f1e8", "icons": [{"src": "/icon.png", "sizes": "512x512", "type": "image/png", "purpose": "any"}]}\n';
let out = 'const assets={\n';
for (const [k,f] of files) {
  const lines = fs.readFileSync('src/'+f,'utf8').split('\n');
  out += JSON.stringify(k)+':[\n' + lines.map(l=>JSON.stringify(l.replace(/^[ \t]+/, m=>m))).join(',\n') + '\n].join("\\n"),\n';
}
out += '"/manifest.webmanifest":'+JSON.stringify(manifest)+'\n};\n';
const serve = `function serve(path){if(!Object.hasOwn(assets,path))return new Response(null,{status:404});const type=path==='/'||path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'application/manifest+json';return new Response(assets[path],{headers:{'Content-Type':type+'; charset=utf-8'}});}`;
out += serve+'\n'+fs.readFileSync('src/worker_rest.js','utf8');
// strip leading indentation on code lines (string lines start with a quote so they keep their inner spaces)
out = out.split('\n').map(l=>l.replace(/^[ \t]+/,'')).join('\n');
fs.writeFileSync('dist/worker.js', out);
console.log(out.length, out.split('\n').length, Math.max(...out.split('\n').map(l=>l.length)));
