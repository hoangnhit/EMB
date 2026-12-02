// All positions in the embroidery stream are tenths of a millimetre.
const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const tau = 2*Math.PI;

function fabric(image, colour, scale) {
  const base = rgb(colour), pitch = Math.max(2.5,scale*1.55);
  for (let y=0; y<image.height; y++) {
    for (let x=0; x<image.width; x++) {
      const warp=x/pitch, weft=y/pitch;
      const over=(Math.floor(warp)+Math.floor(weft))%2;
      const curve=Math.cos(tau*(over?warp:weft));
      const grain=((x*73+y*151+x*y*3)%31)/31-.5;
      const light=1-.038*curve+.018*grain;
      const offset=4*(y*image.width+x);
      for(let c=0;c<3;c++) image.data[offset+c]=base[c]*light+2*(1-curve);
      image.data[offset+3]=255;
    }
  }
}

function stitch(image,x0,y0,x1,y1,colour,radius,index) {
  const dx=x1-x0,dy=y1-y0,length=Math.hypot(dx,dy);
  if(length<.1)return;
  const ux=dx/length,uy=dy/length;
  const horizontal=Math.abs(ux)>=Math.abs(uy);
  const major=horizontal?ux:uy, a=horizontal?x0:y0, b=horizontal?x1:y1;
  const limit=horizontal?image.width:image.height, cross=horizontal?image.height:image.width;
  const extent=radius+1.2, band=extent/Math.abs(major)+1;
  const normalLight=(uy*.64-ux*.77);
  const sheen=.085+.18*Math.abs(normalLight);
  const phase=(index*.61803398875%1)*tau;
  for(let i=Math.max(0,Math.floor(Math.min(a,b)-extent));i<=Math.min(limit-1,Math.ceil(Math.max(a,b)+extent));i++){
    const centre=(horizontal?y0:x0)+(i+.5-a)*(horizontal?uy:ux)/major;
    for(let j=Math.max(0,Math.floor(centre-band));j<=Math.min(cross-1,Math.ceil(centre+band));j++){
      const x=horizontal?i:j,y=horizontal?j:i;
      const px=x+.5-x0,py=y+.5-y0;
      const along=px*ux+py*uy,side=py*ux-px*uy;
      const end=Math.max(0,-along,along-length);
      const depth=Math.min(1,Math.max(0,Math.min(along,length-along)/(radius*2.8)));
      const r=radius*(.66+.34*depth);
      const distance=Math.hypot(side,end), alpha=Math.min(1,Math.max(0,r+.5-distance));
      if(alpha===0)continue;
      const n=Math.max(-1,Math.min(1,side/r));
      const z=Math.sqrt(Math.max(0,1-n*n));
      const twist=Math.cos(along*tau/(radius*3.1)+n*3.4+phase);
      const shine=Math.pow(Math.max(0,.86*z+.46*n*normalLight),5)*sheen*(.84+.16*twist);
      const light=(.66+.34*z+.065*n*normalLight+.021*twist)*(.77+.23*depth);
      const offset=(y*image.width+x)*4;
      for(let c=0;c<3;c++){
        const shade=colour[c]*light+(255-colour[c]*.65)*shine;
        image.data[offset+c]+=(shade-image.data[offset+c])*alpha;
      }
    }
  }
}

let cached;
export function drawThread(canvas,model,bounds,ground,count,view={zoom:1,x:0,y:0}){
  const [left,top,right,bottom]=bounds, ctx=canvas.getContext('2d');
  const scale=view.zoom*Math.min((canvas.width-72)/Math.max(right-left,1),(canvas.height-72)/Math.max(bottom-top,1));
  const signature=[view.zoom,view.x,view.y,model.revision,ground,...model.colors,canvas.width,canvas.height].join('|');
  if(!cached||cached.canvas!==canvas||cached.model!==model||cached.signature!==signature||count<cached.count){
    const image=ctx.createImageData(canvas.width,canvas.height);
    fabric(image,ground,scale);
    cached={canvas,model,signature,image,count:0,colours:model.colors.map(rgb)};
    ctx.putImageData(image,0,0);
  }
  if(count===cached.count)return;
  const ox=view.x+(canvas.width-scale*(left+right))/2,oy=view.y+(canvas.height-scale*(top+bottom))/2;
  const radius=Math.max(.48,1.24*scale),points=model.lines;
  for(let i=cached.count;i<count;i++){
    if(model.cuts?.has(i))continue;
    const k=i*5;
    stitch(cached.image,ox+points[k]*scale,oy+points[k+1]*scale,ox+points[k+2]*scale,oy+points[k+3]*scale,cached.colours[points[k+4]],radius,i);
  }
  cached.count=count;
  ctx.putImageData(cached.image,0,0);
}
