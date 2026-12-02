// Units are 0.1 mm. Exclude repeated long satin stitches from suggestions.
export function suggestCuts(lines){
  const cuts=new Set();
  for(let k=0;k<lines.length;k+=5){
    const dx=lines[k+2]-lines[k],dy=lines[k+3]-lines[k+1],len=Math.hypot(dx,dy);
    if(len<38)continue;
    const nearby=[];let parallel=false;
    for(let j=Math.max(0,k-35);j<=Math.min(lines.length-5,k+35);j+=5){
      if(j===k||lines[j+4]!==lines[k+4])continue;
      const a=lines[j+2]-lines[j],b=lines[j+3]-lines[j+1],n=Math.hypot(a,b);
      if(n<1)continue;
      nearby.push(n);
      if(n>len*.55 && Math.abs(dx*a+dy*b)>.88*n*len)parallel=true;
    }
    nearby.sort((a,b)=>a-b);
    if(!parallel && nearby.length>=3 && len>3*nearby[Math.floor(nearby.length/2)])cuts.add(k/5);
  }
  return cuts;
}
export function nearestStitch(lines,x,y,tolerance){
  let best=-1,limit=tolerance*tolerance;
  for(let k=0;k<lines.length;k+=5){
    const dx=lines[k+2]-lines[k],dy=lines[k+3]-lines[k+1];
    const u=Math.max(0,Math.min(1,((x-lines[k])*dx+(y-lines[k+1])*dy)/(dx*dx+dy*dy||1)));
    const d=(x-lines[k]-u*dx)**2+(y-lines[k+1]-u*dy)**2;
    if(d<=limit){limit=d;best=k/5;}
  }
  return best;
}
