// Cada pestaña puede consultar un campeonato distinto sin modificar la sesión del organizador.
export function fetchSheet(path:string,options?:RequestInit){
  const id=new URLSearchParams(window.location.search).get('torneo');
  return fetch(id?path+'&torneo='+encodeURIComponent(id):path,options);
}
