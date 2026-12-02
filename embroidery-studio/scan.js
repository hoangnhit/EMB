import {columns} from './layout.js';
export async function scanImage(src, progress) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(3, 3400 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  // Clear tall columns of thread samples so the adjacent small codes form isolated words.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const dense = new Uint8Array(canvas.width);
  for (let x = 0; x < canvas.width; x++) {
    let ink = 0;
    for (let y = 0; y < canvas.height; y += 4) {
      const index = 4 * (y * canvas.width + x);
      const r = pixels[index], g = pixels[index + 1], b = pixels[index + 2];
      if (Math.max(r,g,b) - Math.min(r,g,b) > 36 || Math.max(r,g,b) < 125) ink++;
    }
    dense[x] = ink * 4 > canvas.height * .24;
  }
  for (let x = 0; x < dense.length;) {
    if (!dense[x]) { x++; continue; }
    const start = x;
    while (x < dense.length && dense[x]) x++;
    if (x - start > canvas.width * .025) ctx.fillRect(start, 0, x - start, canvas.height);
  }
  // Binarize against the paper surrounding each character, including gray photographed paper.
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const stride = canvas.width + 1;
  const integral = new Float64Array(stride * (canvas.height + 1));
  for (let y = 0; y < canvas.height; y++) {
    let sum = 0;
    for (let x = 0; x < canvas.width; x++) {
      const i = 4 * (y * canvas.width + x);
      sum += frame.data[i+1];
      integral[(y+1)*stride+x+1] = integral[y*stride+x+1] + sum;
    }
  }
  const radius = Math.max(10, Math.round(canvas.width / 80));
  for (let y = 0; y < canvas.height; y++) {
    const top = Math.max(0,y-radius), bottom = Math.min(canvas.height,y+radius+1);
    for (let x = 0; x < canvas.width; x++) {
      const left = Math.max(0,x-radius), right = Math.min(canvas.width,x+radius+1);
      const mean = (integral[bottom*stride+right]-integral[top*stride+right]-integral[bottom*stride+left]+integral[top*stride+left])/((bottom-top)*(right-left));
      const i = 4*(y*canvas.width+x);
      frame.data[i] = frame.data[i+1] = frame.data[i+2] = frame.data[i+1] < mean-24 ? 0 : 255;
    }
  }
  ctx.putImageData(frame,0,0);
  const base = new URL('ocr/', document.baseURI).href;
  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', workerBlobURL: false,
    corePath: base + 'tesseract-core-lstm.js', langPath: base,
    logger: event => { if (event.status === 'recognizing text') progress(Math.round(event.progress * 100)); }
  });
  try {
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    const {data} = await worker.recognize(canvas, {}, {tsv:true});
    const labels = [];
    for (const row of data.tsv.split('\n')) {
      const [level,,,,,,left,top,width,height,confidence,word] = row.split('\t');
      if (level !== '5' || !word) continue;
      const code = word.trim().toUpperCase().replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g,'');
      if (!/^[A-Z]{0,3}\d{3,6}$/.test(code)) continue;
      labels.push({id:crypto.randomUUID(),code,confidence:Number(confidence),x:(+left + width/2)/canvas.width,y:(+top + height/2)/canvas.height});
    }
    const groups = columns(labels).filter(group => group.length >= 2);
    const headings = [];
    if (groups.length) {
      const first = Math.min(...groups.flat().map(label => label.y));
      const centers = groups.map(group => group.reduce((sum,l)=>sum+l.x,0)/group.length);
      const pitch = centers.length>1 ? (centers.at(-1)-centers[0])/(centers.length-1) : .2;
      const gaps = groups.flatMap(group => {
        const ys = group.map(l=>l.y).sort((a,b)=>a-b);
        return ys.slice(1).map((y,i)=>y-ys[i]).filter(g=>g>.008 && g<.1);
      }).sort((a,b)=>a-b);
      const step = gaps[Math.floor(gaps.length/2)] || .035;
      // Only share row centers across columns when their observed rows align.
      const rows = [];
      for (const label of labels.slice().sort((a,b)=>a.y-b.y)) {
        let row = rows.at(-1);
        if (!row || label.y-row[0].y > step*.32) rows.push(row=[]);
        row.push(label);
      }
      const lattice = rows
        .map(row=>row.reduce((sum,l)=>sum+l.y,0)/row.length);
      const regular = groups.length>=3 && lattice.length>=4 && lattice.every((y,i)=>!i || Math.abs((y-lattice[i-1])/step-1)<.32)
        && groups.every(group=>group.length>=lattice.length*.3 && group.every(l=>lattice.some(y=>Math.abs(l.y-y)<step*.33)));
      if (regular) {
        await worker.setParameters({tessedit_pageseg_mode:'8',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'});
        const tile = document.createElement('canvas');
        tile.width = 320; tile.height = 100;
        const tc = tile.getContext('2d');
        for (const [col,x] of centers.entries()) {
          for (const y of lattice) {
            const old = groups[col].find(l=>Math.abs(l.y-y)<step*.33);
            const width = pitch*.43*img.width, height = step*.58*img.height;
            tc.fillStyle='white'; tc.fillRect(0,0,320,100);
            tc.drawImage(img,x*img.width-width/2,y*img.height-height/2,width,height,12,8,296,84);
            const sample = tc.getImageData(12,8,296,84);
            const gray = [];
            for(let k=0;k<sample.data.length;k+=4) gray.push(sample.data[k+1]);
            gray.sort((a,b)=>a-b);
            const threshold = gray[Math.floor(gray.length*.03)]*.56 + gray[Math.floor(gray.length*.8)]*.44;
            for(let k=0;k<sample.data.length;k+=4) {
              const v = sample.data[k+1]<threshold ? 0 : 255;
              sample.data[k]=sample.data[k+1]=sample.data[k+2]=v;
            }
            tc.putImageData(sample,12,8);
            const read = await worker.recognize(tile);
            const code = read.data.text.trim().toUpperCase();
            const usable = /^[A-Z]{0,3}[0-9]{3,6}$/.test(code);
            if (old) {
              old.review = !usable || old.code!==code || old.confidence<75 || read.data.confidence<75;
              if (usable && old.code!==code) old.alternative = code;
            } else {
              labels.push({id:crypto.randomUUID(),code:usable?code:'?',x,y,review:true});
            }
          }
        }
      }
      // The printed headings sit above the swatches, to the right of their code labels.
      const strip = document.createElement('canvas');
      strip.width = canvas.width;
      const top = Math.max(0,first-2.25*step);
      strip.height = Math.max(1,Math.round((first-.72*step-top)*canvas.height));
      const header = strip.getContext('2d');
      header.drawImage(img,0,top*img.height,img.width,strip.height*img.height/canvas.height,0,0,strip.width,strip.height);
      await worker.setParameters({tessedit_pageseg_mode:'10',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'});
      for (const x of centers) {
        const left = Math.max(0,Math.round((x+.16*pitch)*strip.width));
        const width = Math.min(strip.width-left,Math.round(.46*pitch*strip.width));
        if (width<=0) continue;
        const read = await worker.recognize(strip,{rectangle:{left,top:0,width,height:strip.height}});
        const name = read.data.text.trim();
        if (/^(?:[A-Z]|[0-9]{1,2})$/.test(name)) headings.push({x,name});
      }
      const votes = new Map();
      for (const h of headings.filter(item=>/^[A-Z]$/.test(item.name))) {
        const start = h.name.charCodeAt(0)-centers.indexOf(h.x);
        votes.set(start,(votes.get(start)||0)+1);
      }
      const winner = [...votes].sort((a,b)=>b[1]-a[1])[0];
      if (winner && winner[1]>=2 && winner[1]>headings.length/2 && winner[0]>=65 && winner[0]+centers.length<=91) {
        headings.splice(0,headings.length,...centers.map((x,i)=>({x,name:String.fromCharCode(winner[0]+i)})));
      }
    }
    return {labels,headings};
  } finally {
    await worker.terminate();
  }
}
