import {getVercelOidcToken} from '@vercel/oidc';
import {decodePhoto,type Lectura} from '../../lib/foto';

import {cards} from './cuadricula';
import {instructions} from '../../lib/lectura-dot';
export async function readImage(photo:Buffer){
  const token=process.env.AI_GATEWAY_API_KEY||await getVercelOidcToken().catch(()=>'');
  if(!token)throw Error('No se pudo autenticar el lector de Vercel. La planilla manual sigue disponible.');
  const url='data:image/jpeg;base64,'+photo.toString('base64');
  const detail=await cards(photo).catch(()=>undefined);
  const additional=detail?detail.sheets.map((buf,i)=>[
    {type:'text',text:['Marcador de A','Marcador de B','Parciales y final','Nómina A, en juego y faltas','Nómina B, en juego y faltas'][i]},
    {type:'image_url',image_url:{url:'data:image/jpeg;base64,'+buf.toString('base64')}}]).flat():[];
  async function request(model:string,digits=false){
    const system=digits?
      'Eres un lector de dígitos escritos a mano con tinta roja y negra. Recibirás dos imágenes A y B. Cada imagen tiene filas de seis casillas separadas por un espacio blanco, salvo la última fila. Devuelve JSON con solo dos claves A y B. Para cada imagen devuelve un array de filas de texto con los dorsales de cada fila separados por espacio, ejemplo {"A":["7 7 23 00 9 14","14 23"],"B":["4 12 12 4"]}. Conserva duplicados y el 00. Lee todas las filas, en orden de lectura. Si una marca es solo una raya escribe un guion en su posición. Para cada casilla ilegible escribe ?. No inventes números ni omitas posiciones.':
      detail?instructions.split('A la derecha se lee')[0]+'El progresivo se lee aparte. Deja ambos progresivos vacíos. Usa las ampliaciones de parciales y nóminas, copia los dos nombres de equipos del encabezado.':instructions;
    const content=digits?[...additional.slice(0,4),{type:'text',text:'Lee los dorsales de izquierda a derecha. Las imágenes A y B tienen respectivamente '+detail?.blocks.map(list=>list.length).join(' y ')+' casillas incluyendo líneas de cierre. No cuentes el margen blanco del final.'}]:
      [{type:'text',text:'Lee esta planilla y responde exclusivamente con el JSON solicitado.'},{type:'image_url',image_url:{url}},...additional.slice(4)];
    const response=await fetch('https://ai-gateway.vercel.sh/v1/chat/completions',{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(85000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({model,max_tokens:6000,reasoning_effort:'low',response_format:{type:'json_object'},
        messages:[{role:'system',content:system},{role:'user',content}]})
    });
    if(!response.ok)throw Error('HTTP'+response.status);
    const message=(await response.json()).choices?.[0]?.message?.content;
    if(typeof message!=='string')throw Error('Sin lectura');
    return JSON.parse(message.replace(/^\x60\x60\x60(?:json)?|\x60\x60\x60$/gi,''));
  }
  async function read(model:string):Promise<Lectura>{
    const [raw,groups]=await Promise.all([request(model),detail?request(model,true).catch(()=>null):null]);
    const result=decodePhoto(raw);
    if(detail)for(const [i,s] of result.lados.entries()){
      const rows=groups?.[i?'B':'A'];
      const expected=detail.blocks[i];
      const values=Array.isArray(rows)?rows.flatMap(r=>String(r).trim().split(/[ ,;]+/)):[];
      const check=values.length===expected.length;
      const pairs:string[]=[];
      for(const [k,cell] of expected.entries()){
        const value=values[k]||'?';
        if(cell.n>Number(s.total)&&value==='-')continue;
        pairs.push(cell.n+':'+(/^(00|0|[1-9]\d?)$/.test(value)?value:'?'));
      }
      s.progresivo=pairs.join(' ');
      if((!check||s.progresivo.includes('?'))&&!result.aviso)result.aviso='Comprueba las marcas del progresivo de '+s.equipo+'.';
    }
    return result;
  }
  const results=await Promise.allSettled(['google/gemini-2.5-flash','openai/gpt-5-mini'].map(read));
  const readings=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
  if(readings.length)return readings;
  const errors=results.map(r=>r.status==='rejected'?r.reason?.message:'');
  if(errors.includes('HTTP402'))throw Error('No hay créditos de lectura disponibles en Vercel. Usa Planilla.');
  if(errors.includes('HTTP429'))throw Error('El lector alcanzó su límite temporal. Intenta en un minuto.');
  if(errors.some(e=>e==='HTTP401'||e==='HTTP403'))throw Error('Vercel no autorizó la lectura. Revisa la activación de los créditos de AI Gateway en tu cuenta.');
  if(errors.some(x=>String(x).startsWith('HTTP')))throw Error('El servicio de lectura no está disponible. Intenta más tarde.');
  throw Error('No se pudo leer la planilla. Toma una foto nítida y completa, de frente y sin sombras.');
}
