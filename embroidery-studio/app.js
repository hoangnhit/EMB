import {readShared,publishShared,unlock,unlocked,lock} from './shared.js';
import {t} from './locale.js';
import {locate} from './layout.js';
import {scanImage} from './scan.js';
import {seed} from './seed.js';

const $ = id => document.getElementById(id);
const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('thien-duc-thread-catalog', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('catalog');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function storage(mode, operation) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('catalog', mode);
    const request = operation(transaction.objectStore('catalog'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
let boards = structuredClone(seed);
let brands = [];
let filter;
let revision='';
let reading=false;
let localCopy;
let syncEpoch=0;
async function refreshShared(){
  if(reading||writing||editing||document.hidden)return;
  reading=true;
  const epoch=syncEpoch;
  try {
    const {sha,data}=await readShared();
    if(epoch!==syncEpoch||writing||editing)return;
    if(!validate(data))throw Error('invalid');
    if(sha!==revision){boards=data.boards;brands=data.brands||[];revision=sha;render();}
    $('sharedStatus').textContent=t('Bảng chung · Tự cập nhật');
  } catch { $('sharedStatus').textContent=t('Chưa kết nối bảng chung · Đang thử lại'); }
  finally {reading=false;}
}

const brandOf = board => board.brand ?? '';
const brandTitle = board => brandOf(board) || t('Chưa phân hãng');
function brandNames() {
  return [...new Set([...brands,...boards.map(brandOf).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'vi'));
}
function brandOptions(select, value) {
  select.replaceChildren(new Option(t('Chưa phân hãng'),''),...brandNames().map(name=>new Option(name,name)));
  select.value = value;
}
let editing = false;
let selected;
let moving;
let currentLabel;
let currentBoard;
let noticeTimer;
let writing = false;
const registered = new Map();
const normalized = value => value.trim().toUpperCase();

function notify(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => $('notice').hidden = true, 4000);
}

async function save(update, message, nextBrands = brands) {
  if (writing || !editing || !unlocked() || !revision) return false;
  writing = true;
  try {
    const next = structuredClone(boards);
    const replacement = update(next);
    revision=await publishShared({version:1,boards:replacement??next,brands:nextBrands},revision);
    syncEpoch++;
    brands = nextBrands;
    boards = replacement ?? next;
    render();
    notify(message);
    return true;
  } catch(error) {
    if(error.message==='conflict'){
      editing=false;lock();render();setTimeout(refreshShared,0);
      notify(t('Bảng chung vừa thay đổi. Hãy mở lại để sửa.'));
    }else notify(t('Chưa lưu lên bảng chung. Kiểm tra quyền ghi, kết nối và kích thước dữ liệu (tối đa 24 MB).'));
    return false;
  } finally {
    writing = false;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, className, action) {
  const node = element('button', className, text);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function updateMatches() {
  const query = normalized($('query').value);
  const matches = [];
  for (const [key, entry] of registered) {
    const {tag, label} = entry;
    const hit = Boolean(query && label.code.includes(query));
    tag.classList.toggle('hit', hit && query.length > 1);
    tag.classList.toggle('dim', Boolean(query.length > 1 && !hit));
    tag.classList.toggle('active', key === selected);
    if (hit) matches.push([key, entry]);
  }
  const target = $('results');
  target.replaceChildren();
  if (!query) return;
  matches.sort((a, b) => Number(b[1].label.code === query) - Number(a[1].label.code === query));
  if (!matches.length) {
    target.textContent = t('Không tìm thấy mã ') + query;
    return;
  }
  const exact = matches.filter(([,entry])=>entry.label.code===query);
  if (!exact.length && matches.length>5) {
    target.textContent = matches.length+t(' vị trí phù hợp · Nhập thêm ký tự để chọn đúng mã.');
    for (const [,entry] of matches) entry.tag.classList.remove('hit');
    return;
  }
  for (const [key, {label, board, position}] of (exact.length ? exact : matches)) {
    const row = button('', 'match-row', () => reveal(key));
    row.append(element('strong','',label.code),element('span','',board.name+' · '+position));
    target.append(row);
  }
}

function reveal(key) {
  selected = key;
  updateMatches();
  const tag = registered.get(key).tag;
  tag.scrollIntoView({behavior:'smooth', block:'center'});
  tag.focus({preventScroll:true});
}

const scanQueue = new Set();
let scanning = false;
async function queueScan(id) {
  scanQueue.add(id);
  if (scanning) return;
  scanning = true;
  const status = $('scanStatus');
  status.hidden = false;
  while (scanQueue.size) {
    const boardId = scanQueue.values().next().value;
    const board = boards.find(item => item.id === boardId);
    try {
      if (!board) continue;
      const progress = value => status.textContent = t('Đang quét ') + board.name + ' · ' + value + '%';
      progress(0);
      const {labels:found,headings} = await scanImage(board.image, progress);
      await save(next => {
        const target = next.find(item => item.id === boardId);
        if (!target || target.image !== board.image) return;
        for (const label of found) {
          const old = target.labels.find(old => Math.abs(old.x-label.x)<.023 && Math.abs(old.y-label.y)<.009);
          if (!old) target.labels.push({...label,review:label.review ?? label.confidence<75});
          else if (!old.verified) {
            old.review = old.code!==label.code || (label.review ?? label.confidence<75);
            old.alternative = old.code!==label.code ? label.code : label.alternative;
          }
        }
        target.headings = headings;
        target.layoutScanned = true;
        target.reviewScanned = true;
        target.scanDone = true;
      }, found.length ? t('Đã quét ') + board.name + t('. Bấm nhãn để kiểm tra hoặc sửa mã.') : t('Chưa đọc được mã. Hãy thử ảnh rõ hơn.'));
    } catch {
      notify(t('Quét ảnh chưa thành công. Bấm Quét mã để thử lại.'));
    } finally {
      scanQueue.delete(boardId);
    }
  }
  status.hidden = true;
  scanning = false;
}

function render() {
  registered.clear();
  const container = $('boards');
  container.replaceChildren();
  container.classList.toggle('editing', editing);
  $('editor').hidden = !editing;
  $('mode').textContent = editing ? t('✓  Xong cập nhật') : t('⚙  Cập nhật bảng');
  $('mode').setAttribute('aria-pressed', String(editing));
  const names = brandNames();
  if (boards.some(board=>!brandOf(board)) || !names.length) names.push('');
  if (!names.includes(filter)) filter = names[0];
  const tabs = $('brandTabs');
  tabs.replaceChildren();
  for (const name of names) {
    const tab = button(name || t('Chưa phân hãng'), 'outline', () => {
      filter = name;
      selected = moving = null;
      render();
    });
    tab.setAttribute('aria-pressed',String(name===filter));
    tabs.append(tab);
  }
  $('groupTitle').textContent = filter || t('Chưa phân hãng');
  const visible = boards.filter(board=>brandOf(board)===filter);
  let total = 0;
  for (const board of visible) {
    const card = element('article', 'card');
    const head = element('div', 'cardhead');
    const info = element('div', '');
    info.append(element('h3', '', board.name), element('p', '', brandTitle(board) + ' · ' + board.labels.length + t(' nhãn') + (board.labels.some(l=>l.review) ? ' · '+board.labels.filter(l=>l.review).length+t(' cần kiểm tra (viền cam)') : '')));
    head.append(info);
    if (editing && board.labels.some(item=>item.review)) {
      head.append(button(t('Đối chiếu từng ô'),'outline',()=>startReview(board)));
    }
    const original = button(t('Xem ảnh gốc'),'outline',()=>{
      const on = card.classList.toggle('original-only');
      original.textContent = on ? t('Hiện nhãn') : t('Xem ảnh gốc');
      original.setAttribute('aria-pressed',String(on));
    });
    head.append(original);
    if (editing) {
      const controls = element('div', 'actions');
      controls.append(
        button(t('Quét mã'), 'outline', () => queueScan(board.id)),
        button(t('Sửa bảng'), 'outline', () => openBoard(board)),
        button(t('Xóa bảng'), 'danger', () => {
          if (confirm(t('Xóa ') + board.name + t(' và toàn bộ nhãn của bảng này?'))) {
            void save(next => next.filter(item => item.id !== board.id), t('Đã xóa bảng.'));
          }
        })
      );
      head.append(controls);
    }
    const canvas = element('div', 'canvas');
    const image = element('img', '');
    image.src = board.image;
    image.alt = t('Ảnh ') + board.name;
    image.draggable = false;
    canvas.append(image);
    canvas.onclick = event => {
      if (!editing || event.target !== image) return;
      const rect = image.getBoundingClientRect();
      const point = {x:(event.clientX - rect.left) / rect.width, y:(event.clientY - rect.top) / rect.height};
      if (moving) {
        if (moving.boardId !== board.id) {
          notify(t('Chọn vị trí mới trên bảng chứa nhãn.'));
          return;
        }
        const {labelId} = moving;
        void save(next => {
          const label = next.find(item => item.id === board.id).labels.find(item => item.id === labelId);
          Object.assign(label, point);
        }, t('Đã đổi vị trí nhãn.')).then(ok => { if (ok) moving = null; });
        return;
      }
      openLabel(board, point);
    };
    const positions = locate(board);
    for (const label of board.labels) {
      const position = positions.get(label.id);
      const key = board.id + '/' + label.id;
      const tag = button(label.code, 'tag', () => {
        
        if (editing) {
          if (moving) {
            notify(t('Bấm lên ảnh để đặt vị trí mới của nhãn.'));
            return;
          }
          openLabel(board, label);
        } else {
          selected = key;
          updateMatches();
          notify(label.code + ' · ' + position + ' · ' + brandTitle(board) + ' · ' + board.name);
        }
      });
      tag.classList.toggle('needs-review',Boolean(label.review));
      tag.style.left = label.x * 100 + '%';
      tag.style.top = label.y * 100 + '%';
      tag.title = label.code + ' · ' + position + ' · ' + brandTitle(board) + ' · ' + board.name;
      canvas.append(tag);
      registered.set(key, {tag, label, board, position});
    }
    card.append(head, canvas);
    container.append(card);
    total += board.labels.length;
  }
  if (!visible.length) container.append(element('p', '', t('Chưa có bảng màu. Vào Cập nhật bảng để thêm ảnh.')));
  $('count').textContent = visible.length + t(' bảng · ') + total + t(' mã');
  updateMatches();
}

let reviewQueue = [];
function startReview(board, firstId) {
  reviewQueue = board.labels.filter(l=>l.review).sort((a,b)=>Math.abs(a.x-b.x)>.045 ? a.x-b.x : a.y-b.y).map(l=>l.id);
  if (firstId) reviewQueue = [firstId,...reviewQueue.filter(id=>id!==firstId)];
  nextReview(board.id);
}
function nextReview(boardId) {
  const board = boards.find(b=>b.id===boardId);
  while (reviewQueue.length) {
    const id = reviewQueue.shift();
    const label = board?.labels.find(l=>l.id===id && l.review);
    if (label) { openLabel(board,label,true); return; }
  }
  $('labelDialog').close();
}
$('skipLabel').onclick = ()=>nextReview(currentLabel.boardId);
function openLabel(board, label, reviewing=false) {
  currentLabel = {boardId:board.id, ...label,reviewing};
  $('labelTitle').textContent = label.id ? t('Sửa mã chỉ') : t('Gắn mã chỉ');
  $('labelTitle').textContent = reviewing ? t('Đối chiếu mã chỉ') : $('labelTitle').textContent;
  $('reviewPosition').textContent = [brandTitle(board),board.name,locate(board).get(label.id)].filter(Boolean).join(' · ');
  $('skipLabel').hidden = !reviewing;
  $('confirmLabel').textContent = reviewing ? t('Xác nhận và tiếp tục') : t('Lưu mã');
  $('code').value = label.code==='?' ? '' : label.code ?? '';
  $('removeLabel').hidden = $('moveLabel').hidden = !label.id || reviewing;
  const crop = $('labelCrop');
  const src = new Image();
  const context = crop.getContext('2d');
  context.clearRect(0,0,crop.width,crop.height);
  src.onload = () => {
    if (currentLabel.boardId!==board.id || currentLabel.x!==label.x || currentLabel.y!==label.y) return;
    const w=src.width*.17, h=w/5;
    context.drawImage(src,label.x*src.width-w*.24,label.y*src.height-h/2,w,h,0,0,crop.width,crop.height);
  };
  src.src = board.image;
  $('suggestion').textContent = (label.id ? (label.code==='?' ? t('Máy chưa đọc được mã.') : t('Mã đang đối chiếu: ')+label.code) : '') + (label.alternative && label.alternative!=='?' ? t(' · Lần đọc khác: ')+label.alternative : '');
  if (!$('labelDialog').open) $('labelDialog').showModal();
  $('code').focus();
  $('code').select();
}

$('labelForm').onsubmit = async event => {
  event.preventDefault();
  const code = normalized($('code').value);
  if (!code || code==='?') { $('code').focus(); return; }
  const {boardId, id, x, y} = currentLabel;
  if (await save(next => {
    const board = next.find(entry => entry.id === boardId);
    if (id) Object.assign(board.labels.find(label => label.id === id), {code, verified:true, review:false, alternative:null});
    else board.labels.push({id:crypto.randomUUID(), code, x, y, verified:true});
  }, t('Đã lưu mã ') + code + '.')) {
    if (currentLabel.reviewing) nextReview(boardId);
    else $('labelDialog').close();
  }
};

$('removeLabel').onclick = async () => {
  const {boardId, id} = currentLabel;
  if (await save(next => {
    const board = next.find(entry => entry.id === boardId);
    board.labels = board.labels.filter(label => label.id !== id);
  }, t('Đã xóa nhãn.'))) $('labelDialog').close();
};
$('moveLabel').onclick = () => {
  moving = {boardId:currentLabel.boardId, labelId:currentLabel.id};
  $('labelDialog').close();
  notify(t('Bấm lên ảnh để chọn vị trí mới.'));
};
function openBoard(board) {
  currentBoard = board;
  $('boardForm').reset();
  $('boardTitle').textContent = board ? t('Cập nhật bảng') : t('Thêm bảng màu');
  $('boardName').value = board?.name ?? '';
  brandOptions($('boardBrand'),board ? brandOf(board) : filter);
  $('photo').required = !board;
  $('photoNote').textContent = board ? t('Nếu thay ảnh, các nhãn giữ nguyên vị trí tương đối. Kiểm tra lại nhãn nếu bố cục ảnh thay đổi.') : t('Chọn ảnh rõ nét của bảng chỉ. Sau khi lưu, bấm vào ảnh để đặt nhãn.');
  $('boardDialog').showModal();
}

async function prepareImage(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', .92);
  } finally {
    bitmap.close();
  }
}

$('boardForm').onsubmit = async event => {
  event.preventDefault();
  const name = $('boardName').value.trim();
  const file = $('photo').files[0];
  const brand = $('boardBrand').value;
  const board = currentBoard;
  if (!name) return;
  try {
    const id = board?.id ?? crypto.randomUUID();
    const image = file ? await prepareImage(file) : board.image;
    if (await save(next => {
      if (board) Object.assign(next.find(item => item.id === board.id), {name, image, brand});
      else next.push({id, name, image, brand, labels:[]});
    }, t('Đã lưu ') + name + '.')) {
      $('boardDialog').close();
      if (file) void queueScan(id);
    }
  } catch {
    notify(t('Không mở được ảnh này. Hãy thử ảnh JPG, PNG hoặc WebP.'));
  }
};

function validate(data) {
  if (data?.version !== 1 || !Array.isArray(data.boards)) return false;
  const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
  const unique = list => new Set(list.map(item => item?.id)).size === list.length;
  const coordinate = value => typeof value === 'number' && value >= 0 && value <= 1;
  return (data.brands === undefined || (Array.isArray(data.brands) && data.brands.every(name=>text(name,80) && name!=='*'))) && unique(data.boards) && data.boards.every(board =>
    (board.brand == null || board.brand === '' || text(board.brand,80)) && text(board?.id, 80) && text(board.name, 80) && typeof board.image === 'string' &&
    (/^data:image\/(webp|png|jpeg);base64,[a-z0-9+/=]+$/i.test(board.image) || seed.some(item => item.image === board.image)) &&
    Array.isArray(board.labels) && unique(board.labels) && board.labels.every(label =>
      text(label?.id, 80) && text(label.code, 32) && coordinate(label.x) && coordinate(label.y)));
}

$('backup').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1, boards, brands})], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'thien-duc-bang-chi.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('restore').onclick = () => $('importFile').click();
$('importFile').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!validate(data)) throw new Error('invalid backup');
    if (confirm(t('Thay toàn bộ dữ liệu đang có bằng bản sao này?'))) {
      await save(() => data.boards, t('Đã nhập bản sao.'), data.brands ?? []);
    }
  } catch {
    notify(t('Tệp sao lưu không hợp lệ.'));
  }
};
$('mode').onclick = () => {
  if(writing)return;
  if(editing){editing=false;syncEpoch++;lock();moving=null;render();void refreshShared();return;}
  $('adminKey').value='';$('authError').textContent='';$('authDialog').showModal();
};
$('authForm').onsubmit=async event=>{
  event.preventDefault();
  try{
    await unlock($('adminKey').value.trim());$('adminKey').value='';
    syncEpoch++;const {sha,data}=await readShared();if(!validate(data))throw Error();
    revision=sha;boards=data.boards;brands=data.brands||[];editing=true;render();$('authDialog').close();
  }catch{lock();$('authError').textContent=t('Kiểm tra token và kết nối rồi thử lại.');}
};
$('localPublish').onclick=async()=>{
  if(!localCopy?.boards?.length){notify(t('Máy này chưa có bảng cũ.'));return;}
  if(!confirm(t('Đưa các bảng trên máy này lên danh mục công khai? Bảng trùng ID sẽ dùng bản trên máy.')))return;
  const merged=new Map(boards.map(b=>[b.id,b]));
  for(const b of localCopy.boards)merged.set(b.id,b);
  await save(()=>[...merged.values()],t('Đã cập nhật bảng chung.'),[...new Set([...brands,...localCopy.brands])]);
};
$('add').onclick = () => openBoard();
$('query').oninput = () => {
  selected = null;
  updateMatches();
};
$('query').onkeydown = event => {
  if (event.key === 'Enter') $('results').querySelector('button')?.click();
};
$('clear').onclick = () => {
  $('query').value = '';
  selected = null;
  updateMatches();
  $('query').focus();
};
document.querySelectorAll('[data-close]').forEach(node => {
  node.onclick = () => node.closest('dialog').close();
});
try{
  const saved=await storage('readonly',s=>s.get('boards'));
  if(saved)localCopy={boards:saved,brands:(await storage('readonly',s=>s.get('brands')))??[]};
}catch{}
render();
await refreshShared();
setInterval(refreshShared,10000);
document.addEventListener('visibilitychange',refreshShared);
$('addBrand').onclick = () => {
  $('brandForm').reset();
  $('brandDialog').showModal();
  $('brandName').focus();
};
$('brandForm').onsubmit = async event => {
  event.preventDefault();
  const name = $('brandName').value.trim();
  if (!name || name==='*') return;
  const existing = [...brands,...boards.map(brandOf)].find(item=>normalized(item)===normalized(name));
  if (!existing && !await save(()=>{},t('Đã tạo hãng ')+name,[...brands,name])) return;
  filter = existing || name;
  $('brandDialog').close();
  render();
};

document.addEventListener('threadlanguage',render);
