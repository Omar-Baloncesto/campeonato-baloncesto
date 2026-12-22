import 'server-only';
import {SPREADSHEET_ID,getAccessToken} from './sheets';
import {imprimir} from './imprimir';
import {editable} from './planilla';
const api='https://sheets.googleapis.com/v4/spreadsheets/'+SPREADSHEET_ID;
async function google(url:string,body?:unknown){
  const token=await getAccessToken();
  if(!token)throw Error('Acceso de la cuenta de Sheets no disponible');
  const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(16000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error('Google '+r.status);
  return r;
}
const anchor=(row:number,col:number)=>row+':'+col;
const quote=(s:string)=>'"'+s.replaceAll('"','""')+'"';
type Cell={formulaValue?:string;numberValue?:number;stringValue?:string};
type Sheet={properties:{sheetId:number;title:string};merges?:{startRowIndex:number;endRowIndex:number;startColumnIndex:number;endColumnIndex:number}[]};
export function valuesForActa(data:string[][],sheet:Sheet){
  const input=new Map<string,Cell>();
  const at=(r:number,c:number)=>String(data[r]?.[c]??'').trim();
  const put=(r:number,c:number,value=at(r,c))=>input.set(anchor(r,c),value?{stringValue:value}:{});
  for(const [r,c] of [...editable,[0,3],[0,24],[2,12],[2,18],[3,4],[64,26]])put(r,c);
  for(const side of [0,1]){
    for(const [offset,title] of [[27,'Entrenador'],[28,'Asistente Entrenador']] as const){
      const row=offset+24*side;
      put(row,0,[title,at(row,4)].filter(Boolean).join(' · '));
    }
    for(let i=0;i<160;i++)put(13+i%40,21+3*side+4*Math.floor(i/40));
    for(let i=0;i<5;i++){
      const col=28+5*side,v=at(55+i,col);
      input.set(anchor(55+i,col),v?{numberValue:Number(v)}:{});
      // La parte acumulada de la app no debe sustituir las etiquetas A y B.
      put(55+i,col-2,'');put(55+i,col+1,'');
    }
    // Las fórmulas originales siguen disponibles al cambiar de encuentro en Sheets.
    const first=15+side*24,team=side?'Y1':'D1';
    for(let j=0;j<12;j++)put(first+j,14);
    for(const col of [2,13]){
      const letter=col===2?'B':'D';
      const original='IFERROR(QUERY(JUGADORES!B2:D121;"select '+letter+' where C = " &INDEX(EQUIPOS!A2:A11; MATCH('+team+'; EQUIPOS!B2:B11; 0));0);"")';
      const roster=Array.from({length:12},(_,j)=>quote(at(first+j,col))).join(';');
      const formulaValue='=IF(AND($E$4='+quote(at(3,4))+';'+team+'='+quote(at(0,side?24:3))+');{'+roster+'};'+original+')';
      input.set(anchor(first,col),{formulaValue});
    }
  }
  const requests:unknown[]=[];
  for(const [key,value] of input){
    const [r,c]=key.split(':').map(Number);
    if(sheet.merges?.some(m=>r>=m.startRowIndex&&r<m.endRowIndex&&c>=m.startColumnIndex&&c<m.endColumnIndex&&(r!==m.startRowIndex||c!==m.startColumnIndex)))continue;
    requests.push({updateCells:{start:{sheetId:sheet.properties.sheetId,rowIndex:r,columnIndex:c},
      rows:[{values:[{userEnteredValue:value}]}],fields:'userEnteredValue'}});
  }
  return requests;
}
export async function exportActa(data:string[][],existing=false,name='PLANILLA'){
  const {sheets}=await (await google(api+'?fields=sheets(properties(sheetId,title),merges)')).json();
  const sheet:Sheet=sheets.find((s:Sheet)=>s.properties.title===name);
  if(!sheet)throw Error('Falta PLANILLA');
  if(!existing)await google(api+':batchUpdate',{requests:valuesForActa(data,sheet)});
  const check=async()=>{
    const {values:v}=await (await google(api+'/values/'+encodeURIComponent(name+'!A1:AK68')+'?valueRenderOption=FORMATTED_VALUE')).json();
    for(const [r,c] of [[0,3],[0,24],[3,4],[62,28],[62,33],[64,26]]){
      if(String(v[r]?.[c]??'').trim()!==String(data[r]?.[c]??'').trim())return false;
    }
    if(!existing)for(const base of [15,39])for(let i=base;i<base+12;i++)for(const c of [2,13,14]){
      if(String(v[i]?.[c]??'').trim()!==String(data[i]?.[c]??'').trim())return false;
    }
    return true;
  };
  for(let i=0;!await check();i++){
    if(i===2)throw Error('La planilla de Google no coincide con el acta');
    await new Promise(ok=>setTimeout(ok,850));
  }
  const fields='sheets(merges,data(rowMetadata(pixelSize),columnMetadata(pixelSize),rowData(values(formattedValue,effectiveFormat(backgroundColor,textFormat(bold,italic,fontSize,foregroundColor),horizontalAlignment,verticalAlignment,borders)))))';
  const result=await (await google(api+'?ranges='+encodeURIComponent(name+'!A1:AK68')+'&fields='+fields)).json();
  const snapshot=result.sheets[0];
  if(snapshot.data[0].rowData[3]?.values[4]?.formattedValue!==data[3][4])throw Error('La planilla cambió durante la exportación');
  const pdf=imprimir(snapshot);
  if(pdf.length<1000||pdf.subarray(0,5).toString()!=='%PDF-'||pdf.length>3500000)throw Error('PDF inválido');
  return pdf;
}
