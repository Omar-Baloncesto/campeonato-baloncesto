import sharp from 'sharp';

function peaks(score:number[],count:number,start:number,until:number,min:number,max:number){
  const win=Math.max(1,Math.round(min*.12));
  const best=score.map((s,i)=>{
    let p=i;
    for(let x=Math.max(0,i-win);x<=Math.min(score.length-1,i+win);x++)if(score[x]>score[p])p=x;
    return p;
  });
  let quality=0,first=0,delta=0;
  for(let a=Math.round(start);a<=until;a++)for(let step=min;step<max;step+=.04){
    if(a+step*(count-1)>=score.length-1)break;
    let sum=0;
    for(let j=0;j<count;j++){
      const center=Math.round(a+step*j),p=best[center];
      sum+=Math.min(.7,Math.max(0,score[p]-.18))*(1-.13*Math.abs(center-p));
    }
    if(count===17)sum+=2*(Math.min(.95,score[best[a]])+Math.min(.95,score[best[Math.round(a+16*step)]]))+a/score.length*10;
    if(count===41){const stop=Math.round(a+40*step);sum+=4*score[best[a]]+5*score[best[stop]];}
    if(sum>quality){quality=sum;first=a;delta=step;}
  }
  const positions=Array.from({length:count},(_,i)=>best[Math.round(first+delta*i)]);
  return {positions,quality:quality/count};
}
export async function grid(file:Buffer){
  const meta=await sharp(file,{limitInputPixels:16000000}).metadata();
  if(!meta.height||!meta.width||meta.width/meta.height<.54||meta.width/meta.height>.95)return;
  const {data,info:{width:w,height:h}}=await sharp(file,{limitInputPixels:16000000}).rotate().resize({height:1600}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  if(w/h<.54||w/h>.95)return;
  const ink=(x:number,y:number)=>{
    const p=3*(Math.round(x)+Math.round(y)*w);
    return Math.min(data[p],data[p+1],data[p+2])<120?1:0;
  };
  function cols(yr:number){
    const y=Math.round(yr*h),height=Math.round(h*.055);
    return peaks(Array.from({length:w},(_,x)=>{
      let sum=0;for(let j=0;j<height;j++)sum+=ink(x,y+j);
      return sum/height;
    }),17,w*.41,w*.6,w*.019,w*.034);
  }
  const lines=[.25,.47,.71].map(cols);
  if(lines.some(l=>l.quality<.86))return;
  const x=(c:number,y:number)=>{
    const at=lines.map(l=>l.positions[c]);
    const i=y/h<.4975?0:1,offset=(y/h-[.2775,.4975][i])/[.22,.24][i];
    return Math.round(at[i]+offset*(at[i+1]-at[i]));
  };
  const horizontal=Array.from({length:h},(_,y)=>{
    const a=x(0,y),b=x(16,y);
    let sum=0;for(let i=a;i<b;i++)sum+=ink(i,y);
    return sum/(b-a);
  });
  let header=0;
  for(let y=Math.floor(.11*h);y<.34*h;y++){
    let n=0;for(let i=x(0,y);i<x(16,y);i++){
      const p=3*(i+w*y);
      if(data[p]>data[p+1]+60&&data[p]>110&&data[p+1]<102)n++;
    }
    if(n>.22*w)header=y;
  }
  if(!header)return;
  const all=peaks(horizontal,41,header+16,header+34,h*.0105,h*.0182);
  const step=(all.positions[40]-all.positions[0])/40;
  const rows=[0,1,2,3].map(block=>{
    let prev:{y:number;cost:number;path:number[]}[]=[];
    for(const py of all.positions){
      const now:typeof prev=[];
      for(let j=py-15;j<=py+15;j++){
        const a=x(4*block,j),b=x(4*block+4,j);
        let sum=0;for(let i=a;i<b;i++)sum+=ink(i,j);
        const local=sum/(b-a)-Math.abs(j-py)*.006;
        if(!prev.length){now.push({y:j,cost:local,path:[j]});continue;}
        let top=-Infinity,path:number[]=[];
        for(const p of prev){
          const score=p.cost+local-.036*(j-p.y-step)**2;
          if(score>top){top=score;path=p.path;}
        }
        now.push({y:j,cost:top,path:[...path,j]});
      }
      prev=now;
    }
    const best=prev.sort((a,b)=>b.cost-a.cost)[0];
    return {quality:best.cost/41,positions:best.path};
  });
  if(rows.some(l=>l.quality<.29))return;
  const cells=[0,1].map(side=>Array.from({length:160},(_,index)=>{
    const block=Math.floor(index/40),i=index%40,c=4*block+3*side;
    const top=rows[block].positions[i],bottom=rows[block].positions[i+1];
    const left=x(c,(top+bottom)/2),right=x(c+1,(top+bottom)/2);
    const dx=Math.round((right-left)*.14),dy=Math.round((bottom-top)*.29);
    let n=0,area=0;
    for(let j=top+dy;j<bottom-dy;j++)for(let k=left+dx;k<right-dx;k++){n+=ink(k,j);area++;}
    let dense=0;
    for(let j=top+dy;j<bottom-dy;j++){
      let occupied=0;
      for(let k=left+dx;k<right-dx;k++)occupied+=ink(k,j);
      if(occupied>.19*(right-left-2*dx))dense++;
    }
    return {n:index+1,left,right,top,bottom,ratio:n/area,coverage:dense/(bottom-top-2*dy)};
  }));
  return {data,w,h,lines,rows,cells};
}
export async function cards(file:Buffer){
  const g=await grid(file);
  if(!g)return;
  const {w,h,data,cells}=g;
  const blocks=cells.map(list=>list.filter(c=>c.ratio>.09&&c.coverage>=.1));
  if(blocks.some(v=>!v.length||v.length>95))return;
  const sheets=await Promise.all(blocks.map(async list=>{
    const columns=6,W=columns*134,H=Math.ceil(list.length/columns)*100;
    const pixels=Buffer.alloc(W*H*3,255);

    for(const [i,box] of list.entries()){
      const left=134*(i%columns),top=100*Math.floor(i/columns);
      for(let j=0;j<80;j++)for(let k=0;k<112;k++){
        const y=Math.round(box.top+2+j*(box.bottom-box.top-4)/80),x=Math.round(box.left+2+k*(box.right-box.left-4)/112);
        if(y<0||y>=h||x<0||x>=w)return;
        const a=3*(y*w+x),b=3*((j+top+10)*W+left+11+k);
        for(let d=0;d<3;d++)pixels[b+d]=data[a+d];
      }
    }
    return sharp(pixels,{raw:{width:W,height:H,channels:3}}).jpeg({quality:94}).toBuffer();
  }));
  const {left,top}=cells[0][0],bottom=cells[1][39].bottom;
  if(left<w*.4||bottom>=h-50||sheets.some(s=>!s))return;
  const zoom=(x:number,y:number,b:number,a:number,width:number)=>sharp(data,{raw:{width:w,height:h,channels:3}}).extract({left:x,top:y,width:b,height:a}).resize({width}).jpeg({quality:94}).toBuffer();
  const extra=await Promise.all([zoom(left-20,bottom-5,w-left+20,h-bottom+5,940),
    ...[.06,.60].map(f=>zoom(Math.floor(.55*left),Math.floor(top+(bottom-top)*f),Math.floor(left*.43),Math.round((bottom-top)*.37),590))]);
  return {sheets:[...(sheets as Buffer[]),...extra],blocks};
}
