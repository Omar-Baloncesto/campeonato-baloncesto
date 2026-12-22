import {norm,toISO} from './competencia';
import {matches} from './formato';
import {nomina,teamFouls,teamFields,officialFields,cellKey,type Planilla} from './planilla';
import type {Book} from './gestion-model';

export type FotoLado={equipo:string;enJuego:string;parciales:string[];total:string;progresivo:string;faltas?:string;colectivas?:string;tiempos?:string;tecnico?:string;auxiliar?:string};
export type Lectura={juego:string;fecha:string;aviso:string;mesa?:string[];lados:FotoLado[]};
const field=(v:unknown,n=100)=>{
  if(v==null)return '';
  if(!['string','number'].includes(typeof v)||String(v).length>n)throw Error('Lectura incompleta.');
  return String(v).trim();
};
export function decodePhoto(value:unknown):Lectura{
  const v=value as Record<string,unknown>;
  if(!Array.isArray(v?.lados)||v.lados.length!==2)throw Error('Faltan equipos en la foto.');
  const lados=v.lados.map(s=>{
    if(!s||!Array.isArray(s.parciales)||s.parciales.length!==5)throw Error('Faltan parciales.');
    return {faltas:field(s.faltas,450),colectivas:field(s.colectivas),tiempos:field(s.tiempos),tecnico:field(s.tecnico),auxiliar:field(s.auxiliar),equipo:field(s.equipo),enJuego:field(s.enJuego),total:field(s.total,5),
      parciales:s.parciales.map((x:unknown)=>field(x,5)),progresivo:field(s.progresivo,2500)};
  });
  if(!lados.some(s=>s.equipo||s.progresivo||s.total))throw Error('No se ve el acta.');
  return {mesa:officialFields.map((_,i)=>field(Array.isArray(v.mesa)?v.mesa[i]:'')),juego:field(v.juego,24),fecha:field(v.fecha,24),aviso:field(v.aviso,300),lados};
}
const key=(s:string)=>norm(s).replace(/[\s.-]/g,'');
export const tokens=(s:string)=>s.trim().split(/[\s,;]+/).filter(Boolean);
export const photoGames=(b:Book)=>matches(b).map(m=>({...m,id:m.key||'KO-'+m.index}));
export function day(s:string){
  const d=s.replace(/[.-]/g,'/').split('/');
  if(d.length!==3||d.some(t=>!/^\d+$/.test(t)))return '';
  if(d[0].length===4)d.reverse();
  if(d[2].length===2)d[2]='20'+d[2];
  const iso=toISO(d.join('/'));
  return isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:'';
}
export function identify(b:Book,f:Lectura){
  const date=day(f.fecha),code=key(f.juego);
  if(!date)return undefined;
  const games=photoGames(b).filter(m=>!m.blocked&&day(m.date)===date&&
    (!code||key(m.id)===code||(/^\d+$/.test(code)&&key(m.id)==='p'+code))&&
    [m.home,m.away].map(key).sort().join('|')===f.lados.map(s=>key(s.equipo)).sort().join('|'));
  return games.length===1?games[0]:undefined;
}
export function distinctGame(b:Book,id:string){
  const games=photoGames(b),m=games.find(g=>g.id===id);
  if(!m||m.blocked||!day(m.date))throw Error('Selecciona un partido con fecha y equipos definidos.');
  const other=games.find(g=>g.id!==id&&!g.blocked&&day(g.date)===day(m.date)&&
    [g.home,g.away].map(key).sort().join('|')===[m.home,m.away].map(key).sort().join('|'));
  if(other)throw Error('Los mismos equipos aparecen el mismo día en '+other.id+' y '+id+'. Corrige la fecha en Fixture.');
  return m;
}
export function canScan(b:Book,id:string){
  const m=distinctGame(b,id);
  if(!m||m.blocked)throw Error('El encuentro aún no está programado o está anulado.');
  if(m.done||m.absent||b.__torneo?.slice(1).some(r=>r[0]===id))
    throw Error(id+' ya tiene un resultado. La foto no puede reemplazarlo.');
  if(m.stage==='Liga'&&[m.home,m.away].some(t=>{
    const i=b.AsistenciasJugadores.findIndex(r=>r[0]==='Equipo: '+t);
    return i>=0&&+b.AsistenciasJugadores[i+2][+b.FIXTURE[m.index][1]]>0;
  }))throw Error('Ya hay registros individuales. Revisa el encuentro en Planilla.');
  return m;
}
function side(b:Book,s:FotoLado,team:string){
  const roster=nomina(b,team).map(p=>p[3]),jugadores=tokens(s.enJuego).sort();
  const error=(msg:string)=>Error(team+' · '+msg);
  if(!jugadores.length||new Set(jugadores).size!==jugadores.length)throw error('Revisa los dorsales en juego.');
  const unknown=jugadores.find(n=>!roster.includes(n));
  if(unknown)throw error('El dorsal '+unknown+' no está inscrito.'+(['0','00'].includes(unknown)?' Comprueba si es 0 o 00.':''));
  const periodos=s.parciales.slice();
  if(periodos.some((x,i)=>!(i===4&&x==='')&&!/^\d{1,3}$/.test(x)))throw error('Revisa los cuatro cuartos y la prórroga.');
  const sum=periodos.reduce((a,v)=>a+Number(v),0);
  if(!/^\d{1,3}$/.test(s.total)||sum!==+s.total)throw error('Los parciales suman '+sum+'. Revisa el total final.');
  let score=0;
  const ends=new Set([0]);
  const canastas=tokens(s.progresivo).map(pair=>{
    const parts=/^(\d{1,3}):(00|0|[1-9]\d?)$/.exec(pair);
    if(!parts)throw error('Revisa «'+pair.slice(0,20)+'» en el progresivo después de '+score+'.');
    const numero=parts[2],valor=+parts[1]-score;
    if(valor<1||valor>3)throw error('Salto de '+score+' a '+parts[1]+' en el progresivo.');
    if(!jugadores.includes(numero))throw error('El dorsal '+numero+' anotó en '+parts[1]+' y no figura en juego.');
    score+=valor;ends.add(score);
    return {numero,valor};
  });
  if(score!==sum)throw error('El progresivo llega a '+score+' y el marcador a '+sum+'.');
  let stop=0;
  periodos.forEach((v,i)=>{
    stop+=Number(v);
    if(!ends.has(stop))throw error('El cuarto '+(i+1)+' termina en '+stop+' y falta esa marca en el progresivo.');
  });
  return {periodos,jugadores,canastas};
}
export function fromPhoto(b:Book,f:Lectura,id:string,reverse=false,preview=false):Planilla{
  const m=preview?photoGames(b).find(x=>x.id===id):canScan(b,id);
  if(!m||m.blocked)throw Error('Selecciona un encuentro programado.');
  if(identify(b,f)?.id!==id||inverted(f,m.home)!==reverse)
    throw Error('La fecha, los equipos o el número no coinciden con este partido. Revisa la foto y el Fixture.');
  const lados=[m.home,m.away].map((team,i)=>side(b,f.lados[reverse?1-i:i],team));
  const normal=lados.map(l=>l.periodos.slice(0,4).reduce((a,x)=>a+Number(x),0));
  if(normal[0]!==normal[1]&&lados.some(l=>+l.periodos[4]))throw Error('Revisa la prórroga. No hay empate al cuarto periodo.');
  if(+f.lados[0].total===+f.lados[1].total)throw Error('El marcador final sigue empatado.');
  const acta:Record<string,string>={};
  for(const [i,[row,col]] of officialFields.entries()){
    const value=f.mesa?.[i];
    if(value)acta[cellKey(row,col)]=value;
  }
  for(const [i,team] of [m.home,m.away].entries()){
    const s=f.lados[reverse?1-i:i],roster=nomina(b,team);
    const fields=teamFields(i);
    const extras=[s.tecnico,s.auxiliar,'',...tokens(s.tiempos||'')];
    for(const [index,[r,c]] of fields.slice(0,11).entries()){
      const v=extras[index];if(v&&v!=='-')acta[cellKey(r,c)]=v;
    }
    for(const [q,n] of tokens(s.colectivas||'').slice(0,4).entries()){
      if(!/^[0-4]$/.test(n)&&n!=='-')throw Error(team+' · Revisa las faltas colectivas del cuarto '+(q+1)+'.');
      for(const [r,c] of teamFouls(i,q).slice(0,Number(n)||0))acta[cellKey(r,c)]='X';
    }
    for(const entry of (s.faltas||'').trim().split(/[;\s]+/).filter(Boolean)){
      const [n,codes]=entry.split(':'),index=roster.findIndex(p=>p[3]===n);
      if(index<0||!codes||codes.split(',').length>5)throw Error(team+' · Revisa las faltas de '+n+'.');
      for(const [j,v] of codes.split(',').entries()){
        if(!/^[a-zA-Z0-9+_-]{1,6}$/.test(v))throw Error(team+' · Falta ilegible del dorsal '+n+'.');
        acta[cellKey(15+24*i+index,15+j)]=v;
      }
    }
  }
  return {partido:id,lados,acta};
}
export const inverted=(f:Lectura,home:string)=>key(f.lados[1].equipo)===key(home);
export function comparePhoto(b:Book,f:Lectura,g?:Lectura){
  const m=identify(b,f),n=g&&identify(b,g);
  if(!m)return 'Revisa la fecha, los equipos y el número de partido.';
  if(m.done)return m.id+' ya fue procesado. El resultado se conserva.';
  if(!g)return 'Solo se obtuvo una lectura. Comprueba los dos equipos.';
  if(m.id!==n?.id||key(f.juego)!==key(g.juego))return 'Las lecturas difieren en la identificación del encuentro.';
  if(f.aviso||g.aviso)return f.aviso||g.aviso;
  if(inverted(f,m.home)!==inverted(g,m.home))return 'Verifica el orden de los equipos.';
  if(JSON.stringify(f.mesa)!==JSON.stringify(g.mesa))return 'Contrasta los datos de la mesa con el papel.';
  for(let i=0;i<2;i++){
    const a=f.lados[i],c=g.lados[i],prefix=a.equipo+' · ';
    if(a.total!==c.total||a.parciales.join('/')!==c.parciales.join('/'))return prefix+'Revisa los parciales y el marcador final.';
    if(tokens(a.enJuego).sort().join()!==tokens(c.enJuego).sort().join())return prefix+'Hay diferencias en los dorsales en juego.';
    const x=tokens(a.progresivo),y=tokens(c.progresivo);
    if(x.join()!==y.join()){
      const j=y.findIndex((t,k)=>t!==x[k]),p=j<0?y.length:j;
      return prefix+'Revisa la anotación '+(p+1)+' del progresivo ('+(x[p]||'vacía')+' / '+(y[p]||'vacía')+').';
    }
    if(a.faltas!==c.faltas||a.colectivas!==c.colectivas||a.tiempos!==c.tiempos||a.tecnico!==c.tecnico||a.auxiliar!==c.auxiliar)
      return prefix+'Revisa las faltas, los tiempos y el cuerpo técnico.';
    if(tokens(a.enJuego).length<5)return prefix+'Se leen menos de cinco participantes.';
  }
  return '';
}
