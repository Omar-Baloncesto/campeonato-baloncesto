import type {Book} from './gestion-model';

export type Entry={name:string;partner:string;category:string;goal:number;city:string;color:string;players:string};
export type Setup={title:string;mode:string;start:string;time:string;duration:number;days:number;size:number;
  limit:number;seconds:number;legs:number;teams:Entry[]};
export type Result={stage:string;index:number;points:string[][];absent:string;date:string;time:string;clear?:boolean};
export type Archive={id:string;title:string;date:string|null;mode:string;revision:number;trash:boolean;active:boolean};
export type Match={stage:string;index:number;label:string;home:string;away:string;date:string;time:string;
  scores:string[];points:string[][];done:boolean;blocked?:boolean;absent?:string;goals?:string[];key?:string};

export const nameOf=(e:Entry)=>e.partner?e.name+' / '+e.partner:e.name;
export const norm=(x:string)=>x.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
export function unique(names:string[]){
  const used=new Set<string>();
  for(const name of names){
    const key=norm(name);
    if(!key||key.length>72||/^(bye|empate|sin jugar|w\.o\.|por definir|jugador|equipo:.*)$/.test(key)||/[\x00-\x1F]/.test(name))throw Error('Revisa los nombres. Usa nombres completos de hasta 72 caracteres.');
    if(used.has(key))throw Error('Nombre repetido: '+name+'. Añade un apellido para distinguirlo.');
    used.add(key);
  }
}
export function integer(v:number,min:number,max:number,label:string){
  if(!Number.isInteger(v)||v<min||v>max)throw Error(label+' debe estar entre '+min+' y '+max+'.');
}
export function validate(s:Setup){
  if(!s.title?.trim()||s.title.length>90)throw Error('Escribe el nombre del campeonato.');
  if(!Array.isArray(s.teams)||!s.teams.length)throw Error('Añade los participantes.');
  integer(s.duration,5,360,'La duración');
  integer(s.days,1,30,'El intervalo en días');
  if(!dateText(s.start)||!validHour(s.time))throw Error('Revisa la fecha y la hora de inicio.');
  unique(s.teams.map(t=>t.name));
  for(const e of s.teams)if(typeof e.players!=='string'||e.players.length>2500||e.city.length>80)throw Error('Revisa la inscripción.');
}
export const validHour=(v:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function dateText(iso:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso) return '';
  return iso.split('-').reverse().join('/');
}
export function toISO(day:string){
  const [d,m,y]=(day||'').split(/[/-]/);
  return y?[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-'):'';
}
export function time24(time:string){
  const m=(time||'').toLowerCase().replace(/[.\s]/g,'').match(/^(\d{1,2}):(\d{2})(am|pm)?$/);
  if(!m)return '';
  return String(m[3]?+m[1]%12+(m[3]==='pm'?12:0):+m[1]).padStart(2,'0')+':'+m[2];
}
export function slot(s:Setup,day:number,position:number){
  const date=new Date(s.start+'T'+s.time+':00Z');
  date.setUTCMinutes(date.getUTCMinutes()+day*s.days*1440+s.duration*position);
  const iso=date.toISOString();
  return [dateText(iso.slice(0,10)),iso.slice(11,16)];
}
export function roundRobin(n:number){
  const order=Array.from({length:n+n%2},(_,i)=>i);
  const rounds:number[][][]=[];
  for(let i=0;i<order.length-1;i++){
    const games:number[][]=[];
    for(let j=0;j<order.length/2;j++){
      const a=order[j],b=order[order.length-1-j];
      if(a<n&&b<n)games.push((j===0?i:j)%2?[b,a]:[a,b]);
    }
    rounds.push(games);
    order.splice(1,0,order.pop()!);
  }
  return rounds;
}
export function validateResult(result:Result,width:number){
  if(!Number.isInteger(result.index)||result.index<0||!Array.isArray(result.points)||result.points.length!==2||
    result.points.some(r=>!Array.isArray(r)||r.length!==width||r.some(v=>typeof v!=='string'||!/^\d{0,3}$/.test(v))))throw Error('Usa números enteros entre 0 y 999.');
  if((result.date&&!dateText(result.date))||(result.time&&!validHour(result.time)))throw Error('Revisa fecha y hora.');
}
export const titleOf=(book:Book)=>book.__torneo?.[0]?.[1]||'Campeonato actual';
export const modeOf=(book:Book)=>book.__torneo?.[0]?.[2]||'';
export const manual=(book:Book)=>book.__torneo?.[0]?.[0]?.startsWith('original')||!book.__torneo;
export const blanks=(n:number)=>Array<string>(n).fill('');
export function normalizeRows(b:Book){
  for(const rows of Object.values(b))for(const row of rows)for(let i=0;i<row.length;i++)row[i]??='';
}

// La edición importada conserva el ancho original. Los nuevos bloques se ajustan al calendario.
export function daysIn(stats:string[][]){
  const end=stats[3]?.indexOf("Suma P1")??-1;
  return end>1?end-1:10;
}
export function attendanceDays(rows:string[][]){
  const end=rows[2]?.indexOf("Asistencia")??-1;
  return end>1?end-1:10;
}
export function parseRoster(text:string,team:string){
  const players=text.split(/\r?\n/).filter(x=>x.trim()).map(line=>{
    const m=/^#?(00|0|[1-9]\d?)[.\s,-]+(.+)$/.exec(line.trim());
    if(!m)throw Error(team+" · Escribe dorsal y nombre, por ejemplo 7 Ana Pérez. Usa 0, 00 o del 1 al 99.");
    return [m[1],m[2].trim()];
  });
  if(players.length>12||new Set(players.map(r=>r[0])).size!==players.length)
    throw Error(team+" · Máximo 12 jugadores, cada uno con un dorsal distinto.");
  return players;
}
export function validateExtra(p:string[][]){
  const normal=p.map(r=>r.slice(0,4).reduce((a,v)=>a+Number(v),0));
  if(normal[0]!==normal[1]&&p.some(r=>+r[4]>0))throw Error("Solo hay prórroga si el cuarto periodo termina en empate.");
}
export function disqualified(rows:string[][]){
  const counts=new Map<string,number>();
  for(const r of rows.slice(1))if(r[11]&&!/^RET/i.test(r[10]))counts.set(r[11],(counts.get(r[11])||0)+1);
  return new Set([...counts].filter(([,n])=>n>=2).map(([name])=>name));
}
