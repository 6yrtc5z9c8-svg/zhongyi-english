const decoder = new TextDecoder();
export async function unzip(buffer, label='Excel') {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const u16 = offset => view.getUint16(offset,true);
  const u32 = offset => view.getUint32(offset,true);
  let end = bytes.length-22;
  while (end>=0 && bytes.length-end<=65557 && (u32(end)!==0x06054b50 || end+22+u16(end+20)!==bytes.length)) end--;
  if (end<0 || bytes.length-end>65557) throw new Error('無法讀取 '+label+' 壓縮格式');
  const entries = new Map();
  let pos = u32(end+16);
  for (let index=0;index<u16(end+10);index++) {
    if (u32(pos)!==0x02014b50) throw new Error(label+' 檔案已損壞');
    const nameLength = u16(pos+28);
    const name = decoder.decode(bytes.subarray(pos+46,pos+46+nameLength));
    entries.set(name,{offset:u32(pos+42), compressed:u32(pos+20), size:u32(pos+24), method:u16(pos+10)});
    pos += 46+nameLength+u16(pos+30)+u16(pos+32);
  }
  let budget = 55_000_000;
  return async name => {
    const entry = entries.get(name);
    if (!entry) return null;
    budget -= entry.size;
    if (budget<0) throw new Error(label+' 內容超過可處理大小');
    const {offset,method} = entry;
    if (u32(offset)!==0x04034b50) throw new Error(label+' 檔案已損壞');
    const start=offset+30+u16(offset+26)+u16(offset+28);
    const data=bytes.subarray(start,start+entry.compressed);
    if (method===0 && data.length===entry.size) return decoder.decode(data);
    if (method!==8) throw new Error('不支援這種 '+label+' 壓縮格式');
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    let output='', length=0;
    const textDecoder=new TextDecoder();
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      length+=value.length;
      if (length>entry.size) { await reader.cancel(); throw new Error(label+' 壓縮資料大小不符'); }
      output+=textDecoder.decode(value,{stream:true});
    }
    if (length!==entry.size) throw new Error(label+' 壓縮資料大小不符');
    return output+textDecoder.decode();
  };
}
const scan = (node, tag) => [...node.getElementsByTagNameNS('*',tag)];
const parse = text => {
  const doc = new DOMParser().parseFromString(text,'application/xml');
  if (scan(doc,'parsererror').length) throw new Error('Excel 工作表格式有誤');
  return doc;
};
const headings = {
  term:/^(英文|單字|詞彙|詞條|詞目|單字\/片語|單字／片語|英文單字|word|term|vocabulary|單字（英文）|選項原文|選項詞目)$/i,
  meaning:/^(中文.*|釋義.*|翻譯|詞義|meaning|definition|translation)$/i,
  priority:/^(優先級|優先等級|priority)$/i,
  years:/^(全部出現年度|出現年度)$/,
  positions:/^(選項位置)$/,
  domain:/^(領域)$/
};
const synonymHeadings = {
  group:/^語義分組$/, term:/^實際詞目$/, meaning:/^中文$/, years:/^出現年度$/, hint:/^辨析提示$/
};
const optionHeadings = {
  year:/^年度$/, qno:/^題號$/, option:/^原文選項$/, role:/^分類$/
};
const clean = value => value.trim().slice(0,500);
const tiers = {'S+':3,'S':3,'A':2,'B':1};
export async function readWords(file) {
  if (file.size>20_000_000) throw new Error('請選取 20 MB 以下的 Excel 檔案');
  const get = await unzip(await file.arrayBuffer());
  const workbook = parse(await get('xl/workbook.xml'));
  const rels = Object.fromEntries(scan(parse(await get('xl/_rels/workbook.xml.rels')),'Relationship')
    .filter(node=>node.getAttribute('Type').endsWith('/worksheet'))
    .map(node=>[node.getAttribute('Id'),new URL(node.getAttribute('Target'),'https://xlsx.invalid/xl/').pathname.slice(1)]));
  const raw = await get('xl/sharedStrings.xml');
  const shared = raw ? scan(parse(raw),'si').map(node=>scan(node,'t').map(t=>t.textContent).join('')) : [];
  const words = new Map();
  const synonyms = new Map();
  const options = new Map();
  for (const sheet of scan(workbook,'sheet')) {
    const id = [...sheet.attributes].find(attr=>attr.localName==='id')?.value;
    if (!rels[id]) continue;
    const source=clean(file.name+' · '+sheet.getAttribute('name'));
    let columns, synonymColumns, optionColumns;
    for (const row of scan(parse(await get(rels[id])),'row')) {
      const values = Object.fromEntries(scan(row,'c').map(cell => {
        const rawValue=scan(cell,'v')[0]?.textContent || '';
        const type=cell.getAttribute('t');
        const value=type==='s' ? shared[Number(rawValue)] || '' : type==='inlineStr' ? scan(cell,'t').map(t=>t.textContent).join('') : rawValue;
        return [cell.getAttribute('r').replace(/[0-9]/g,''),clean(value)];
      }));
      if (!columns && !synonymColumns && !optionColumns) {
        const entries=Object.entries(values);
        const find = table => Object.fromEntries(Object.entries(table).map(([name,regex])=>[name,entries.find(([,value])=>regex.test(value))?.[0]]));
        const keys=find(headings), synKeys=find(synonymHeadings), optKeys=find(optionHeadings);
        if (synKeys.group && synKeys.term && synKeys.meaning) synonymColumns=synKeys;
        else if (optKeys.year && optKeys.qno && optKeys.option) optionColumns=optKeys;
        else if (keys.term && keys.meaning) columns=keys;
        if (Number(row.getAttribute('r'))>=25 && !columns && !synonymColumns && !optionColumns) break;
        continue;
      }
      if (optionColumns) {
        const year=Number(values[optionColumns.year]), qno=Number(values[optionColumns.qno]), option=values[optionColumns.option];
        if (!Number.isInteger(year) || !Number.isInteger(qno) || !option || !/[a-z]/i.test(option) || option.length>100) continue;
        options.set(year+'|'+qno+'|'+option.toLowerCase(),{year, qno, option, role:(values[optionColumns.role]||'').slice(0,30)});
        continue;
      }
      if (synonymColumns) {
        const term=values[synonymColumns.term], group=values[synonymColumns.group];
        if (!term || !group || !/[a-z]/i.test(term) || term.length>100) continue;
        synonyms.set(term.toLowerCase(),{term, group, meaning:values[synonymColumns.meaning]||'',
          years:values[synonymColumns.years]||'', hint:values[synonymColumns.hint]||''});
        continue;
      }
      const term=values[columns.term], meaning=values[columns.meaning];
      if (!term || !meaning || !/[a-z]/i.test(term) || term.length>100) continue;
      const tier=(values[columns.priority]||'').toUpperCase();
      const priority=tiers[tier] ?? (tier ? 0 : 1);
      const word={term,meaning,source,priority,tier:tier||'',years:values[columns.years]||'',positions:values[columns.positions]||'',domain:values[columns.domain]||''};
      const id=term.toLowerCase(), old=words.get(id);
      if (!old) words.set(id,word);
      else if (old.priority<priority || (old.priority===priority && !old.years && word.years)) words.set(id,{...word,meaning:old.priority>priority?old.meaning:word.meaning});
    }
  }
  const result=[...words.values()];
  result.synonyms=[...synonyms.values()];
  result.options=[...options.values()];
  return result;
}
