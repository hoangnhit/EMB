import {t} from './locale.js';
function median(values) {
  const sorted = values.slice().sort((a,b) => a-b);
  return sorted[Math.floor(sorted.length/2)];
}

export function columns(labels) {
  const groups = [];
  for (const label of labels.slice().sort((a,b) => a.x-b.x)) {
    let group = groups.at(-1);
    if (!group || label.x - group[0].x > .05) {
      group = [];
      groups.push(group);
    }
    group.push(label);
  }
  return groups;
}

export function locate(board) {
  const groups = columns(board.labels);
  const starts = groups.filter(g=>g.length>=3).map(g=>Math.min(...g.map(l=>l.y)));
  const first = median(starts);
  const result = new Map();
  const range = board.name.match(/\b([A-Z])\s*[-–]\s*[A-Z]\b/);
  groups.forEach((group,i) => {
    group.sort((a,b)=>a.y-b.y);
    const differences = group.slice(1).map((l,j)=>l.y-group[j].y).filter(n=>n>.005);
    const step = median(differences);
    let row = Math.abs(group[0].y-first) < 2.4*step ? Math.max(1,1+Math.round((group[0].y-first)/step)) : 1;
    group.forEach((label,j)=>{
      if(j) {
        const gap = (label.y-group[j-1].y)/step;
        row += Number.isFinite(gap) && gap<3.4 ? Math.max(1,Math.round(gap)) : 1;
      }
      const heading = board.headings?.find(h=>Math.abs(h.x-label.x)<.05)?.name ||
        (range ? String.fromCharCode(range[1].charCodeAt(0)+i) : String(i+1));
      result.set(label.id,t('Cột ')+heading+t(' · Dòng ')+row);
    });
  });
  return result;
}
