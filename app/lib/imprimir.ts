import {jsPDF} from 'jspdf';
type Color={red?:number;green?:number;blue?:number};
type Line={style?:string;color?:Color};
type Cell={formattedValue?:string;effectiveFormat?:{backgroundColor?:Color;
  horizontalAlignment?:string;verticalAlignment?:string;
  textFormat?:{bold?:boolean;italic?:boolean;fontSize?:number;foregroundColor?:Color};
  borders?:{top?:Line;bottom?:Line;left?:Line;right?:Line}}};
type Merge={startRowIndex:number;endRowIndex:number;startColumnIndex:number;endColumnIndex:number};
type Size={pixelSize?:number};
export type Template={merges?:Merge[];data:{columnMetadata:Size[];rowMetadata:Size[];rowData:{values?:Cell[]}[]}[]};
function axis(count:number,dimensions:Size[],fallback:number){
  const axis=[0];
  for(let i=0;i<count;i++)axis.push(axis[i]+(dimensions[i]?.pixelSize||fallback));
  return axis;
}
const color=(x:Color|undefined):[number,number,number]=>[x?.red,x?.green,x?.blue].map(c=>Math.round((c||0)*255)) as [number,number,number];
export function imprimir(sheet:Template){
  const pdf=new jsPDF({unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true});
  const {columnMetadata,rowMetadata,rowData}=sheet.data[0];
  const X=axis(37,columnMetadata,100),Y=axis(68,rowMetadata,21);
  const {getHeight,getWidth}=pdf.internal.pageSize;
  const w=getWidth(),h=getHeight(),k=Math.min((w-26)/X[37],(h-26)/Y[68]);
  const x=(i:number)=>(w-k*X[37])/2+X[i]*k,y=(i:number)=>(h-k*Y[68])/2+Y[i]*k;
  const cell=(r:number,c:number)=>rowData[r]?.values?.[c]||{};
  const mergeAt=(r:number,c:number)=>sheet.merges?.find(g=>g.startRowIndex===r&&g.startColumnIndex===c);
  const covered=new Set<number>();
  for(const m of sheet.merges??[])for(let r=m.startRowIndex;r<m.endRowIndex;r++)for(let c=m.startColumnIndex;c<m.endColumnIndex;c++)
    if(r!==m.startRowIndex||c!==m.startColumnIndex)covered.add(r*100+c);
  const edge=(line:Line|undefined,x:number,y:number,u:number,v:number)=>{
    if(!line?.style||line.style==='NONE')return;
    pdf.setDrawColor(...color(line.color));
    pdf.setLineWidth(Math.max(.24,k*({SOLID_MEDIUM:2,SOLID_THICK:3,DOUBLE:2}[line.style]||.85)));
    pdf.setLineDashPattern(line.style==='DASHED'?[2,1]:line.style==='DOTTED'?[.5,1]:[],0);
    pdf.line(x,y,u,v);
  };
  for(let r=0;r<68;r++)for(let c=0;c<37;c++){
    if(covered.has(r*100+c))continue;
    const m=mergeAt(r,c);
    const bg=cell(r,c).effectiveFormat?.backgroundColor;
    if(bg&&color(bg).some(n=>n!==255)){
      pdf.setFillColor(...color(bg));pdf.rect(x(c),y(r),x(m?.endColumnIndex??c+1)-x(c),y(m?.endRowIndex??r+1)-y(r),'F');
    }
  }
  for(let r=0;r<68;r++)for(let c=0;c<37;c++){
    if(covered.has(r*100+c))continue;
    const m=mergeAt(r,c);
    let end=m?.endColumnIndex??c+1;
    const bottom=m?.endRowIndex??r+1;
    const item=cell(r,c),fmt=item.effectiveFormat,b=fmt?.borders;
    edge(b?.top,x(c),y(r),x(end),y(r));edge(b?.bottom,x(c),y(bottom),x(end),y(bottom));
    edge(b?.left,x(c),y(r),x(c),y(bottom));edge(b?.right,x(end),y(r),x(end),y(bottom));
    const label=item.formattedValue?.trim().replace(/\s+/g,' ').replace(/[✓✔]/g,'X');
    if(!label)continue;
    if(!m&&r>=54&&c===8)end=20;
    if(!m&&r===67&&c===29)end=37;
    const left=x(c),right=x(end),high=y(bottom)-y(r),font=fmt?.textFormat;
    const align=fmt?.horizontalAlignment==='CENTER'?'center':fmt?.horizontalAlignment==='RIGHT'?'right':'left';
    pdf.setFont('helvetica',(font?.bold?'bold':'')+(font?.italic?'italic':'')||'normal');
    const initial=Math.min(high*.79,(font?.fontSize||10)*1.33*k);
    pdf.setFontSize(initial);
    const size=initial*Math.min(1,Math.max(1,right-left-1.6)/Math.max(pdf.getTextWidth(label),.001));
    pdf.setFontSize(size);pdf.setTextColor(...color(font?.foregroundColor));
    const mid=m?y(r)+high/2:fmt?.verticalAlignment==='TOP'?y(r)+size*.7:fmt?.verticalAlignment==='BOTTOM'?y(bottom)-size*.67:y(r)+high/2;
    pdf.text(label,align==='center'?(left+right)/2:align==='right'?right-.8:left+.8,mid+size*.32,{align});
  }
  return Buffer.from(pdf.output('arraybuffer'));
}
