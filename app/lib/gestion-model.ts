export type Book = Record<string,string[][]>;
export type Edit = { section:string; index:number; row:string[] | null };
export const sport = 'baloncesto';
export const sections:Record<string,{label:string; header:number; width:number; fields?:string[]}> = {
  FIXTURE:{label:'Partidos y resultados',header:1,width:12},
  EQUIPOS:{label:'Equipos y colores',header:1,width:6},
  JUGADORES:{label:'Jugadores',header:1,width:6},
  ListaEquipos:{label:'Marcadores por periodo',header:0,width:12,fields:['ID','Equipo','','','','Equipo / Ronda','1.º','2.º','3.º','4.º','Tiempo adicional','Total']},
  EstadisticasJugadores:{label:'Anotaciones por jornada',header:4,width:35},
  AsistenciasJugadores:{label:'Asistencias',header:4,width:15,fields:['Jugador',...Array.from({length:10},(_,i)=>'Fecha '+(i+1)),'Total','Jornadas','Fracción','Porcentaje']},
  PuntosJugadores:{label:'Puntos por jugador',header:2,width:11,fields:['Jugador','Puntos de 1','Puntos de 2','Puntos de 3','Total','','','Nombre','Puntos','Asistencias','Promedio']},
  TablaPosiciones:{label:'Posiciones y eliminatorias',header:1,width:18},
  EquiposEmpatados:{label:'Desempates',header:1,width:8},
  PLANILLA:{label:'Planilla de juego',header:0,width:36},
  Visitas:{label:'Registro de visitas',header:1,width:4}
};
export function column(index:number):string{
  return (index>=26?column(Math.floor(index/26)-1):'')+String.fromCharCode(65+index%26);
}
export function change(book:Book, edit:Edit) {
  const {section,index,row}=edit;
  const source=book[section];
  if(!Object.hasOwn(sections,section) || !Array.isArray(source) || !Number.isInteger(index) ||
    index<0 || index>source.length) throw Error('Fila no válida.');
  const before=source[index]??[];
  if(row===null){
    if(!before.length) throw Error('No hay datos en esta fila.');
    source[index]=[];
    return before;
  }
  if(!Array.isArray(row) || row.length>80 || !row.every(v=>typeof v==='string' && v.length<=3000 && !v.includes('\u0000')) ||
    !row.some(v=>v.trim())) throw Error('Comprueba los valores de la fila.');
  if(index>=sections[section].header && ['EQUIPOS','JUGADORES','Base de Datos'].includes(section) && (row[0]||row[1])){
    if(!row[0]?.trim() || !row[1]?.trim()) throw Error('Faltan el identificador o el nombre.');
    if(source.some((other,i)=>i!==index && other[0]===row[0])) throw Error('Ese identificador ya está en uso.');
  }
  source[index]=row;
  return before;
}
export function numbers(row:string[],indices:number[]){
  for(const i of indices) if(row[i] && !/^\d{1,6}$/.test(row[i])) throw Error('Usa enteros de cero a seis cifras en la columna '+column(i)+'.');
}
export function rename(book:Book,oldName:string,newName:string){
  if(!oldName || !newName || oldName===newName) return;
  if(!/[a-záéíóúñ]/i.test(oldName) || !/[a-záéíóúñ]/i.test(newName))throw Error("Usa un nombre completo.");
  for(const [name,rows] of Object.entries(book)){
    if(name==='Visitas'||name==='__torneo') continue;
    for(const row of rows) for(let i=0;i<row.length;i++){
      if(row[i]===oldName)row[i]=newName;
      else if(row[i]==='Equipo: '+oldName)row[i]='Equipo: '+newName;
    }
  }
}
