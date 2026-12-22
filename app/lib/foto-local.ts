// El procesamiento se hace en el dispositivo. El lienzo descarta ubicación y otros metadatos.
async function loadImage(file:File){
  if(file.size>35000000)throw Error('Usa una foto de menos de 35 MB.');
  const src=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=src;
    await img.decode().catch(()=>{throw Error('No se pudo abrir esa foto. Prueba con un JPG.');});
    if(Math.max(img.naturalWidth,img.naturalHeight)<750)
      throw Error('La foto es muy pequeña. Acércate y fotografía la hoja completa.');
    return img;
  }finally{URL.revokeObjectURL(src);}
}

function draw(img:HTMLImageElement,limit:number){
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('No se pudo preparar la imagen.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return canvas;
}
function encode(canvas:HTMLCanvasElement){
  return new Promise<Blob|null>(ok=>canvas.toBlob(ok,'image/jpeg',.93));
}

// El lector opcional de Vercel recibe únicamente la foto y mantiene su límite de tamaño.
export async function jpeg(file:File){
  const img=await loadImage(file);
  for(const limit of [2600,2100,1700]){
    const canvas=draw(img,limit);
    const blob=await encode(canvas);
    canvas.width=canvas.height=0;
    if(blob&&blob.size<=3500000)return blob;
  }
  throw Error('Prueba con una imagen más liviana.');
}

// Algunos destinos de Compartir reciben solo el archivo y omiten el texto.
// Conservar la guía también en el JPG, siempre fuera de la hoja del árbitro.
export function wrapGuide(text:string,width:number,measure:(s:string)=>number){
  const lines:string[]=[];
  for(const paragraph of text.split('\n')){
    let line='';
    for(const word of paragraph.split(/\s+/)){
      const next=line?line+' '+word:word;
      if(measure(next)<=width){line=next;continue;}
      if(line)lines.push(line);
      line='';
      for(const char of word){
        if(measure(line+char)>width){lines.push(line);line='';}
        line+=char;
      }
    }
    if(line)lines.push(line);
  }
  return lines;
}

export async function photoForDot(input:File,guide:string){
  const img=await loadImage(input);
  const photo=draw(img,2600);
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('No se pudo preparar la foto. Inténtalo de nuevo.');
  try{
    const w=canvas.width=Math.max(photo.width,1600);
    const h=photo.height,pad=Math.round(w*.023),font=Math.round(w/76),step=Math.ceil(font*1.3);
    const face=font+'px Arial, sans-serif';
    ctx.font=face;
    const lines=wrapGuide(guide,w-2*pad,s=>ctx.measureText(s).width);
    canvas.height=h+2*pad+step*(lines.length+2);
    ctx.fillStyle='white';ctx.fillRect(0,0,w,canvas.height);
    ctx.drawImage(photo,Math.floor((w-photo.width)/2),0);
    ctx.fillStyle='#142538';ctx.fillRect(0,h,w,pad+step);
    ctx.textBaseline='top';ctx.font='bold '+font+'px Arial, sans-serif';ctx.fillStyle='#fff';
    ctx.fillText('DOT   /   Instrucciones para leer la planilla de arriba',pad,h+pad/2);
    ctx.fillStyle='#0f1924';ctx.font=face;
    lines.forEach((line,i)=>ctx.fillText(line,pad,h+2*pad+step*(1+i)));
    const blob=await encode(canvas);
    if(!blob)throw Error('No se pudo generar la imagen. Prueba con otra foto.');
    const name='Planilla-Dot-'+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.jpg';
    return {file:new File([blob],name,{type:'image/jpeg'}),aspect:w/h};
  }finally{
    photo.width=photo.height=canvas.width=canvas.height=0;
  }
}

// Se prepara antes de la confirmación para que share() se invoque durante el toque.
export function shareOptions(device:Pick<Navigator,'share'|'canShare'>,file:File,guide:string){
  if(!device.share||!device.canShare)return null;
  const files=[file];
  try{
    if(!device.canShare({files}))return null;
  }catch{return null;}
  const both={files,text:guide};
  try{if(device.canShare(both))return both;}catch{/* El JPG ya incluye la guía. */}
  return {files};
}
