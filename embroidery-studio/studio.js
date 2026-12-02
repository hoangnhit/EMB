import {suggestCuts,nearestStitch} from './connectors.js';
import {drawThread} from './thread-preview.js';
import {t,lang} from './locale.js';
const $=id=>document.getElementById(id);
let worker, model, name, frame, bounds, busy=false;
let view={zoom:1,x:0,y:0};
let dragged=false;
let message="";
function status(msg){message=msg;$('studioStatus').textContent=t(msg);}
function stop(){cancelAnimationFrame(frame);frame=0;}
function tab(files){
  $('catalog').hidden=files;$('studio').hidden=!files;$('mode').hidden=files;
  $('fileTab').setAttribute('aria-pressed',files);$('threadTab').setAttribute('aria-pressed',!files);
  if(!files)stop();
}
$('fileTab').onclick=()=>tab(true);$('threadTab').onclick=()=>tab(false);
function render(){
  if(!model)return;
  const [left,top,right,bottom]=bounds;
  drawThread($('hoop'),model,bounds,$('ground').value,Number($('timeline').value),view);
  $('stitchStats').textContent=(model.lines.length/5).toLocaleString(lang);
  const mm=n=>(n/10).toLocaleString(lang,{maximumFractionDigits:1})+' mm';
  $('designWidth').textContent=mm(right-left);
  $('designHeight').textContent=mm(bottom-top);
  $('cutInfo').textContent=t('Đường đã ẩn')+' · '+model.cuts.size;
  $('duration').textContent='≈ '+(Number($('timeline').max)/Number($('speed').value)).toFixed(1)+' '+t('phút');
}
function download(url,ext){const link=document.createElement('a');link.href=url;link.download=name.replace(/\.[^.]*$/,'')+'.'+ext;link.click();}
async function open(file){
  if(!file)return;
  stop();worker?.terminate();worker=null;model=null;busy=false;$('designView').hidden=true;
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='emb'){status('File EMB cần xuất sang DST hoặc PES trong Wilcom.');return;}
  if(!['dst','pes','pec'].includes(ext)||file.size>50*1024*1024){status('Chọn file DST, PES hoặc PEC dưới 50 MB.');return;}
  name=file.name;status('Đang đọc mẫu thêu…');
  const w=worker=new Worker('engine/worker.js');
  w.onerror=()=>status('Không thể xử lý file. Hãy mở lại mẫu thêu.');
  w.onmessage=({data})=>{
    busy=false;$('exportFile').disabled=false;
    if(data.error){status('Không thể xử lý file. Hãy mở lại mẫu thêu.');return;}
    if(data.bytes){const url=URL.createObjectURL(new Blob([data.bytes]));download(url,w.outputExt);setTimeout(()=>URL.revokeObjectURL(url),3000);status('');return;}
    resetView();
    model=data.model;model.cuts=suggestCuts(model.lines);model.revision=0;$('writeCuts').checked=false;$('pickCut').setAttribute('aria-pressed','false');bounds=[Infinity,Infinity,-Infinity,-Infinity];
    for(let i=0;i<model.lines.length;i+=5){for(const j of [i,i+2]){const x=model.lines[j],y=model.lines[j+1];bounds=[Math.min(bounds[0],x),Math.min(bounds[1],y),Math.max(bounds[2],x),Math.max(bounds[3],y)];}}
    $('designName').textContent=name;$('timeline').max=model.lines.length/5;$('timeline').value=$('timeline').max;
    renderColors();
    $('designView').hidden=false;status('');render();
  };
  try{const bytes=await file.arrayBuffer();if(w===worker)w.postMessage({kind:'open',ext,bytes},[bytes]);}catch{status('Không thể xử lý file. Hãy mở lại mẫu thêu.');}
}
$('designFile').onchange=e=>open(e.target.files[0]);
$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();open(e.dataTransfer.files[0]);};
$('speed').onchange=render;$('ground').oninput=render;$('timeline').oninput=()=>{stop();render();};
$('end').onclick=()=>{stop();$('timeline').value=$('timeline').max;render();};
$('play').onclick=()=>{if(frame){stop();return;}const bar=$('timeline');let n=+bar.value===+bar.max?0:+bar.value,last=performance.now();function step(now){n+=(now-last)*Number($('speed').value)/60000;last=now;bar.value=Math.floor(n);render();if(n<+bar.max)frame=requestAnimationFrame(step);else stop();}frame=requestAnimationFrame(step);};
$('png').onclick=()=>{
  const canvas=document.createElement('canvas');canvas.width=$('hoop').width;canvas.height=$('hoop').height;
  drawThread(canvas,model,bounds,$('ground').value,Number($('timeline').value));
  download(canvas.toDataURL(),'png');
};
$('exportFile').onclick=()=>{if(busy||!worker||!model)return;busy=true;$('exportFile').disabled=true;worker.outputExt=$('outFmt').value.toLowerCase();worker.postMessage({kind:'export',ext:worker.outputExt,colors:model.colors,cuts:$('writeCuts').checked?[...model.cuts]:[]});};

function renderColors(){
    $('colors').replaceChildren();model.colors.forEach((color,i)=>{const row=document.createElement('label'),picker=document.createElement('input');picker.type='color';picker.value=color;picker.oninput=()=>{model.colors[i]=picker.value;render();};row.append(picker,' '+(i+1)+' · '+model.counts[i].toLocaleString(lang)+' '+t('mũi'));$('colors').append(row);});
}
document.addEventListener('threadlanguage',()=>{status(message);if(model){renderColors();render();}});

$('restoreCuts').onclick=()=>{model.cuts.clear();model.revision++;render();};
$('pickCut').onclick=()=>{
  const active=$('pickCut').getAttribute('aria-pressed')!=='true';
  $('pickCut').setAttribute('aria-pressed',String(active));
  if(active){stop();$('timeline').value=$('timeline').max;render();status('Bấm vào đường chỉ để ẩn hoặc hiện lại.');}else status('');
};
$('hoop').onclick=e=>{
  if(dragged||!model||$('pickCut').getAttribute('aria-pressed')!=='true')return;
  const c=$('hoop'),r=c.getBoundingClientRect(),[l,t,h,b]=bounds;
  const scale=view.zoom*Math.min((c.width-72)/Math.max(h-l,1),(c.height-72)/Math.max(b-t,1));
  const x=((e.clientX-r.left)*c.width/r.width-view.x-(c.width-scale*(l+h))/2)/scale;
  const y=((e.clientY-r.top)*c.height/r.height-view.y-(c.height-scale*(t+b))/2)/scale;
  const idx=nearestStitch(model.lines,x,y,5*c.width/r.width/scale);
  if(idx<0)return;
  if(model.cuts.has(idx))model.cuts.delete(idx);else model.cuts.add(idx);
  model.revision++;render();
};

const hoop=$('hoop');
function resetView(){view={zoom:1,x:0,y:0};zoomControls();}
function zoomControls(){
  $('zoomValue').textContent=Math.round(view.zoom*100)+'%';
  $('zoomOut').disabled=view.zoom<=.5;
  $('zoomIn').disabled=view.zoom>=8;
}
function clampView(){
  const limitX=hoop.width*view.zoom*.48,limitY=hoop.height*view.zoom*.48;
  view.x=Math.max(-limitX,Math.min(limitX,view.x));view.y=Math.max(-limitY,Math.min(limitY,view.y));
}
let paint=0;
function repaint(){if(!paint)paint=requestAnimationFrame(()=>{paint=0;render();});}
function zoomBy(factor,x=0,y=0){
  const zoom=Math.max(.5,Math.min(8,view.zoom*factor)),ratio=zoom/view.zoom;
  view={zoom,x:x+(view.x-x)*ratio,y:y+(view.y-y)*ratio};
  clampView();zoomControls();repaint();
}
$('zoomIn').onclick=()=>zoomBy(Math.SQRT2);
$('zoomOut').onclick=()=>zoomBy(1/Math.SQRT2);
$('zoomFit').onclick=()=>{resetView();repaint();};
function point(e){
  const r=hoop.getBoundingClientRect();
  return {x:(e.clientX-r.left)*hoop.width/r.width-hoop.width/2,y:(e.clientY-r.top)*hoop.height/r.height-hoop.height/2};
}
hoop.addEventListener('wheel',e=>{
  e.preventDefault();const p=point(e);zoomBy(Math.exp(-Math.max(-200,Math.min(200,e.deltaY*(e.deltaMode===1?16:1)))*.002),p.x,p.y);
},{passive:false});
const fingers=new Map();
hoop.onpointerdown=e=>{if(!fingers.size)dragged=false;fingers.set(e.pointerId,point(e));hoop.setPointerCapture(e.pointerId);};
hoop.onpointermove=e=>{
  if(!fingers.has(e.pointerId))return;
  const old=fingers.get(e.pointerId),p=point(e),other=[...fingers].find(([id])=>id!==e.pointerId)?.[1];
  if(other){
    dragged=true;const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(p.x-other.x,p.y-other.y);
    if(before>1)zoomBy(after/before,(old.x+other.x)/2,(old.y+other.y)/2);
    view.x+=(p.x-old.x)/2;view.y+=(p.y-old.y)/2;
  }else{
    if(!dragged && Math.hypot(p.x-old.x,p.y-old.y)<4)return;
    dragged=true;view.x+=p.x-old.x;view.y+=p.y-old.y;
  }
  fingers.set(e.pointerId,p);clampView();repaint();
};
hoop.onlostpointercapture=e=>fingers.delete(e.pointerId);
