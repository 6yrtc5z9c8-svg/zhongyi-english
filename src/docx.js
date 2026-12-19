import {unzip} from './xlsx.js';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const skip = /^(考前複習|閱讀測驗|必背|易混淆|收錄篇章|跨篇|共同文法)/;
const pos = '(?:n|v|vt|vi|adj|adv|prep|conj|pron|phr|aux|det|int)\\.';
const vocabPattern = new RegExp("^([A-Za-z][A-Za-z0-9'’.\\-/ ()…]*?)\\s+((?:"+pos+")(?:/"+pos+")*)?\\s*([^A-Za-z\\s].*)$");
const text = node => {
  let out = '';
  const walk = n => {
    for (const child of n.childNodes) {
      if (child.namespaceURI===W && child.localName==='t') out += child.textContent;
      else if (child.namespaceURI===W && (child.localName==='tab' || child.localName==='br')) out += ' ';
      else if (child.childNodes?.length) walk(child);
    }
  };
  walk(node);
  return out.replace(/\s+/g,' ').trim();
};
export function parseVocab(line) {
  return line.replace(/^單字｜/,'').split('；').map(segment => {
    let part = segment.trim();
    const star = part.startsWith('★');
    part = part.replace(/^★\s*/,'');
    const match = part.match(vocabPattern);
    if (!match) return null;
    const term = match[1].trim().replace(/’/g,"'");
    if (!term || term.length>80) return null;
    return {term, pos:(match[2]||'').trim(), meaning:match[3].trim().slice(0,200), star:star?1:0};
  }).filter(Boolean);
}
export function readReadingXml(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText,'application/xml');
  const passages = [];
  let current = null, paragraph = '', sentence = null, inNotes = false;
  const notes = [];
  const index = new Map();
  for (const p of [...doc.getElementsByTagNameNS(W,'p')]) {
    for (const m of text(p).matchAll(/(?:^|[^A-Za-z])([A-Z])\s+([^｜]+?)｜/g)) if (!index.has(m[2].trim())) index.set(m[2].trim(), m[1].charCodeAt(0)-64);
    if (p.parentNode?.namespaceURI===W && p.parentNode.localName==='tc') continue;
    const style = p.getElementsByTagNameNS(W,'pStyle')[0]?.getAttributeNS(W,'val') || '';
    const value = text(p);
    if (!value) continue;
    if (/^Heading/.test(style)) inNotes = /^Heading/.test(style) && style!=='Heading1' && /^跨篇(近義|辨析)|易混淆複習/.test(value);
    if (inNotes && !/^Heading/.test(style)) { if (/[A-Za-z]/.test(value) && /[一-鿿]/.test(value) && !notes.some(n=>n.note===value)) notes.push({note:value.slice(0,600), passage:(current||passages.at(-1))?.title||'閱讀統整'}); continue; }
    if (style==='Heading1') {
      sentence = null;
      paragraph = '';
      current = skip.test(value) ? null : {title:value.slice(0,120), sentences:[]};
      if (current && !passages.some(item=>item.title===current.title)) passages.push(current);
      else if (current) current = passages.find(item=>item.title===current.title);
    } else if (!current) {
      continue;
    } else if (style==='Heading2') {
      paragraph = value.slice(0,120);
      sentence = null;

    } else if (style==='English') {
      const match = value.match(/^(\d+)\s+(.+)$/);
      if (!match) continue;
      sentence = {para:paragraph, no:Number(match[1]), en:match[2].slice(0,1500), zh:'', words:[]};
      if (!current.sentences.some(item=>item.para===sentence.para && item.no===sentence.no)) current.sentences.push(sentence);
    } else if (style==='Translation' && sentence && !sentence.zh) {
      sentence.zh = value.slice(0,1500);
    } else if (style==='Vocab' && sentence) {
      for (const word of parseVocab(value))
        if (!sentence.words.some(item=>item.term.toLowerCase()===word.term.toLowerCase())) sentence.words.push(word);
    }
  }
  for (const item of passages) item.no = index.get(item.title.split('｜')[0].trim()) || null;
  const out = passages.filter(item=>item.sentences.length);
  out.notes = notes;
  return out;
}
export async function readReading(file) {
  if (file.size>30_000_000) throw new Error('請選取 30 MB 以下的 Word 檔案');
  const get = await unzip(await file.arrayBuffer(),'Word');
  const xmlText = await get('word/document.xml');
  if (!xmlText) throw new Error('這不是 Word (.docx) 檔案');
  const passages = readReadingXml(xmlText);
  if (!passages.length) throw new Error('找不到逐句精讀格式的篇章');
  return passages;
}
