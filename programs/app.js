'use strict';
const $ = id => document.getElementById(id);
const editor = $('editor'), form = $('form'), fields = form.elements;
let db, archived = false, editing;
const request = indexedDB.open('workdesk-programs', 1);
request.onupgradeneeded = () => {
  request.result.createObjectStore('apps', {keyPath:'id'});
  request.result.createObjectStore('files');
};
request.onerror = () => $('message').textContent = '저장소를 열 수 없습니다. 브라우저 권한을 확인하세요.';
request.onsuccess = () => {
  db = request.result;
  $('add').disabled = false;
  render();
};

function save(item, file, detach) {
  const tx = db.transaction(['apps','files'], 'readwrite');
  const apps = tx.objectStore('apps');
  let conflict = false;
  const check = apps.get(item.id);
  check.onsuccess = () => {
    if (check.result?.revision !== item.revision) {
      conflict = true;
      tx.abort();
      return;
    }
    if (file) tx.objectStore('files').put(file,item.id);
    else if (detach) tx.objectStore('files').delete(item.id);
    apps.put({...item,revision:(item.revision || 0)+1});
  };
  tx.onabort = () => alert(conflict ? '다른 탭에서 변경했습니다. 새로고침 후 다시 시도하세요.' : '저장 실패. 브라우저의 남은 용량을 확인하세요.');
  tx.oncomplete = () => {
    editor.close();
    render();
  };
}

function edit(item) {
  editing = item;
  form.reset();
  $('title').textContent = item ? '수정 · 버전 교체' : '프로그램 등록';
  for (const key of ['title','owner','version','url']) fields[key].value = item?.[key] || '';
  $('current').textContent = item?.filename || '';
  $('remove').hidden = !item?.filename;
  editor.showModal();
}
$('add').onclick = () => edit();
form.onsubmit = e => {
  e.preventDefault();
  const item = editing ? structuredClone(editing) : {id:crypto.randomUUID(), archived:false, notes:[], history:[]};
  for (const key of ['title','owner','version','url']) item[key] = fields[key].value.trim();
  if (!item.title) return alert('프로그램명을 입력하세요.');
  if (item.url && new URL(item.url).protocol !== 'https:') return alert('HTTPS 주소를 사용하세요.');
  const file = fields.file.files[0], detach = fields.detach.checked;
  item.filename = file?.name || (detach ? '' : item.filename);
  if (!item.filename && !item.url) return alert('파일 또는 웹 주소가 필요합니다.');
  item.history.push([new Date().toLocaleString('ko-KR'),item.version || '버전 미입력',item.filename,item.url].filter(Boolean).join(' · '));
  archived = item.archived;
  save(item,file,detach);
};
function node(parent,tag,text,action) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (action) el.onclick = action;
  parent.append(el);
  return el;
}
function download(blob,name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function card(item) {
  const box = node($('cards'),'article','');
  node(box,'h2',item.title);
  node(box,'p',[item.owner || '담당자 미지정',item.version || '버전 미입력',item.filename].filter(Boolean).join(' · '));
  const row = node(box,'div','');
  row.className = 'row';
  if (!archived) {
    if (item.url) {
      const link = node(row,'a','웹 실행 ↗');
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'btn primary';
    }
    if (item.filename) node(row,'button','원본 다운로드',()=>{
      const get = db.transaction('files').objectStore('files').get(item.id);
      get.onsuccess = () => get.result ? download(get.result,get.result.name) : alert('파일을 찾을 수 없습니다.');
    });
    node(row,'button','수정 · 교체',()=>edit(item));
    node(row,'button','오류 · 개선 신고',()=>{
      const note = prompt('문제나 개선점을 한두 문장으로 적어 주세요. 민감한 자료는 제외하세요.')?.trim();
      if (note) save({...item,notes:[...item.notes,[new Date().toLocaleString('ko-KR'),item.version || '버전 미입력',item.filename || item.url,note].join(' · ')]});
    });
  }
  node(row,'button',archived?'복원':'보관함으로',()=>save({...item,archived:!item.archived}));
  const history = node(box,'details','');
  node(history,'summary','개선 요청 '+item.notes.length+'건 · 등록 및 변경 이력');
  const report = [item.title,item.owner,'','[개선 요청]',...item.notes,'','[등록 및 변경]',...item.history].join('\n');
  node(history,'pre',report);
  node(history,'button','개발자 전달용 내려받기',()=>download(new Blob(['\ufeff',report],{type:'text/plain;charset=utf-8'}),'개선요청.txt'));
}
function render() {
  const get = db.transaction('apps').objectStore('apps').getAll();
  get.onsuccess = () => {
    $('cards').replaceChildren();
    $('active').setAttribute('aria-pressed',String(!archived));
    $('archive').setAttribute('aria-pressed',String(archived));
    const items = get.result.filter(i=>i.archived===archived);
    $('message').textContent = items.length ? '' : archived ? '보관한 프로그램이 없습니다.' : '웹 주소나 파일을 등록해 주세요.';
    items.forEach(card);
  };
}
$('active').onclick = () => { archived=false; render(); };
$('archive').onclick = () => { archived=true; render(); };
