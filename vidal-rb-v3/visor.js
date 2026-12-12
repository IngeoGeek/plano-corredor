'use strict';
// Instrumentos del visor de Vidal RB.
const iconos={
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12L3 7m9 5 9-5M7.5 4.5l9 5',
  layers:'M12 3 2 8l10 5 10-5L12 3ZM2 12l10 5 10-5M2 16l10 5 10-5',
  file:'M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8m-8 4h6',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Zm-5 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  pen:'m4 16 13-13 4 4L8 20l-5 1 1-5Zm10-10 4 4M14 21h7',
  search:'M17.5 10.5a7 7 0 1 0-14 0 7 7 0 1 0 14 0ZM16 16l5 5',
  orbit:'M7 7C-2 10 2 17 12 17s14-7 5-10M7 13v-1a5 5 0 1 1 10 0v1m-8 6 3-2-3-3',
  top:'M4 4h16v16H4zM4 12h5m6 0h5M12 4v5m0 6v5',
  cut:'M3 19V7l6 4 7-6 5 3v11H3Zm5-2 5-6m0 6 6-7M3 3h5',
  home:'m3 11 9-8 9 8m-16-1v11h5v-7h4v7h5V10',
  ruler:'M2 16 16 2l6 6L8 22 2 16ZM6 12l3 3m0-6 2 2m1-5 3 3',
  close:'m6 6 12 12M6 18 18 6',
  chevron:'m6 9 6 6 6-6',
  reset:'M3 4v6h6M4 9a8.5 8.5 0 1 1 .5 7',
  refresh:'M3 4v6h6M4 9a8.5 8.5 0 0 1 15-3M21 20v-6h-6m5 1a8.5 8.5 0 0 1-15 3',
  database:'M3 6c0-5 18-5 18 0s-18 5-18 0Zm0 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0',
  map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2V5Zm6-2v15m6 3V6'
};
const lista=s=>[...document.querySelectorAll(s)];
lista('[data-ico]').forEach(e=>e.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" class="glyph"><path d="'+iconos[e.dataset.ico]+'"/></svg>'));
const movil=matchMedia('(max-width: 800px) and (orientation:portrait), (max-width:620px)');
const pulsado=(el,on)=>el.setAttribute('aria-pressed',String(on));
function plegar(on){
  document.body.classList.toggle('compacto',on);
  $('#plegar').setAttribute('aria-expanded',String(!on));
}
function panel(id){
  lista('#tabs [aria-controls]').forEach(b=>{
    const k=b.getAttribute('aria-controls'); $( '#'+k).hidden=k!==id; pulsado(b,k===id);
  });
  plegar(false); $('.scroll').scrollTop=0;
}
lista('#tabs [aria-controls]').forEach(b=>b.onclick=()=>panel(b.getAttribute('aria-controls')));
$('#plegar').onclick=()=>plegar(!document.body.classList.contains('compacto'));
$('#ver-puntos').onclick=()=>{panel('points');if(!movil.matches)$('#buscar').focus()};
$('#dismiss').onclick=()=>avisar('');
$('#guardar').onclick=()=>btnOff.click();
function estadoDescarga(){
  const b=$('#guardar');
  b.hidden=btnOff.hidden; b.disabled=btnOff.disabled;
  b.title=btnOff.textContent; b.setAttribute('aria-label',b.title);
  b.querySelector('span').textContent=!b.disabled?'Guardar sin conexión':b.title.includes('Guardado')?'Copia guardada':'Guardando…';
}
new MutationObserver(estadoDescarga).observe(btnOff,{attributes:true,childList:true,subtree:true});
estadoDescarga();
$('#perfil').onclick=()=>pedirNombre();
$('#cancelar-nombre').onclick=()=>{trasNombre=null;$('#quien').hidden=true;if($('#ed').hidden)document.body.classList.remove('bloqueo');$('#perfil').focus()};
$('#anotar').onclick=()=>$('#btn-anotar').click();
$('#sync').onclick=()=>$('#pt-recargar').click();
$('#pt-recargar').addEventListener('click',ev=>{
  if(ORIGEN.tipo==='local'&&!confirm('¿Descartar la vista previa de Excel y volver a leer los datos?'))ev.stopImmediatePropagation();
},true);
$('#pt-origen').setAttribute('aria-live','polite');
function estadoCapas(){
  const grupos=lista('.capa');
  for(const b of grupos){
    const k=CAPAS_ED.find(c=>c.titulo===b.dataset.grupo);
    b.hidden=!k&&vistaActual==='2d';
    b.disabled=stage.classList.contains('corte')&&vistaActual==='3d';
    const total=k?DATOS[k.id]?.length:lista('#mv .et').filter(e=>e.dataset.grupo===b.dataset.grupo).length;
    b.querySelector('small').textContent=total??'';
    if(k)b.dataset.forma=k.simbolo;
  }
  const ver=grupos.filter(b=>!b.hidden);
  $('#todas').disabled=!ver.length||ver[0].disabled;
  $('#todas').textContent=ver.some(b=>b.ariaPressed==='true')?'Ocultar todas':'Mostrar todas';
}
$('#todas').onclick=()=>{
  const visibles=lista('.capa:not([hidden])'), off=visibles.some(b=>b.ariaPressed==='true');
  for(const b of visibles)if((b.ariaPressed==='true')===off)b.click();
};
CAPAS_ED.forEach(k=>$('#tipo').add(new Option(k.titulo,k.id)));
const limpio=t=>String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[-\s]/g,'');
function filtrar(){
  const term=limpio($('#buscar').value),tipo=$('#tipo').value;
  let count=0;
  lista('#pt-tablas .bloque').forEach((block,i)=>{
    const k=CAPAS_ED[i],filas=DATOS[k.id]||[];
    let n=0;
    block.querySelectorAll('.pt-fila').forEach((tr,j)=>{
      const f=filas[j],show=(!tipo||tipo===k.id)&&[k.clave,'bloque','bloques_cortados','manto','mantos','trinchera'].some(c=>limpio(f[c]||'').includes(term));
      tr.hidden=!show;
      if(tr.nextElementSibling?.classList.contains('det'))tr.nextElementSibling.hidden=!show;
      if(show)n++;
    });
    block.hidden=(tipo&&tipo!==k.id)||(!n&&!EDITANDO);count+=n;
    block.querySelector('.cuenta').textContent=' · '+n;
  });
  $('#cuantos').textContent=count?count+(count===1?' punto':' puntos')+(EDITANDO?' · Toca una fila para editar.':' · Toca una fila para localizar.'):'Sin coincidencias. Prueba otro ID o filtro.';
}
$('#tipo').onchange=filtrar; $('#buscar').oninput=filtrar;
function panelListo(){
  estadoCapas(); filtrar();
  const t=ORIGEN.tipo;
  const fuente=({hoja:'Hoja compartida',local:'Excel sin guardar',copia:'Copia local',archivo:'Archivos del proyecto','archivo-sin-hoja':'Datos del proyecto · sin sincronizar'})[t];
  $('#fuente').textContent=fuente+(ORIGEN.fecha?' · '+fechaCorta(ORIGEN.fecha):'');
  $('#origen').title=textoOrigen();$('#origen').classList.toggle('conectado',t==='hoja');
  $('#sync').disabled=EDITANDO;
  $('#pt-recargar').disabled=EDITANDO;
  $('#pt-editar').disabled=false;
  $('#pt-bajar').disabled=false;
  $('#pt-cargar').disabled=false;
}
$('#pt-editar').disabled=$('#pt-bajar').disabled=$('#pt-cargar').disabled=true;
ETIQUETAS_LISTAS.then(estadoCapas);
function elegirPunto(k,f){
  if(midiendo)medir(false);
  if(stage.classList.contains('corte'))camara('general');
  const toggle=botonCapa(k.titulo);if(toggle?.ariaPressed==='false')toggle.click();
  if(movil.matches)plegar(true);
  lista('.pt-fila').forEach(row=>row.classList.toggle('actual',row.closest('[data-layer]').dataset.layer===k.id && row.cells[0].textContent===f[k.clave]));
  lista('.et-din,.pt2d').forEach(e=>e.classList.toggle('elegido',e.dataset.grupo===k.titulo&&e.dataset.id===f[k.clave]));
}
function prepararSeleccion(){
  medir(false); if(stage.classList.contains('corte'))camara('general');
  if(movil.matches)plegar(true);
}
function actualizarModo(){
  const plano=vistaActual==='2d';
  $('#presets').hidden=plano; $('#terreno').hidden=plano;
  $('#guia').textContent=plano?'Toca el plano para consultar coordenadas':'Arrastra para girar · Usa la rueda para acercar';
  if(!plano){medir(false);centroPendiente=null;}
  if(plano&&stage.classList.contains('corte'))camara('general');
  $('#progreso').hidden=plano||!!mv.loaded;
  estadoCapas();
  requestAnimationFrame(()=>{dibujarPozos3d();pedirDespeje()});
}
const alpha=$('#alpha');
let angulo='general';
function superficie(){
  const corte=angulo==='corte';
  $('#valor').textContent=alpha.value+' %';
  alpha.disabled=$('#restaurar').disabled=corte;
  if(!mv.model)return;
  for(const mat of mv.model.materials){
    const ne=mat.name==='terreno_transparente';
    if(!ne&&!mat.name.startsWith('manto_'))continue;
    const p=mat.pbrMetallicRoughness, rgba=Array.from(p.baseColorFactor);
    rgba[3]=corte?0:ne?Number(alpha.value)/100:1;
    if(!ne)mat.setAlphaMode(corte?'BLEND':'OPAQUE');
    p.setBaseColorFactor(rgba);
  }
}
alpha.oninput=superficie;
$('#restaurar').onclick=()=>{alpha.value='32';superficie()};
function camara(tipo){
  angulo=tipo;
  const corte=tipo==='corte';
  stage.classList.toggle('corte',corte);
  if(corte)avisar('Corte L-0 · Se ocultan temporalmente las etiquetas, la cubierta NE y los planos de los mantos.');
  else avisar('');
  lista('[data-cam]').forEach(b=>pulsado(b,b.dataset.cam===tipo));
  mv.cameraTarget=corte?'0.061m 0.087m -0.059m':'auto auto auto';
  mv.cameraOrbit=({general:'0deg 50deg auto',planta:'0deg 0deg auto',corte:'135deg 89deg auto'})[tipo];
  mv.fieldOfView='22deg';superficie();estadoCapas();dibujarPozos3d();pedirDespeje();
}
lista('[data-cam]').forEach(b=>b.onclick=()=>camara(b.dataset.cam));
mv.addEventListener('load',()=>{$('#progreso').hidden=true;superficie()});
mv.addEventListener('camera-change',ev=>{
  if(ev.detail.source==='user-interaction'&&angulo!=='corte')lista('[data-cam]').forEach(b=>pulsado(b,false));
});
$('#home').onclick=()=>{
  if(vistaActual==='2d')visor2d?.viewport.goHome();
  else camara('general');
  lista('.actual,.elegido').forEach(e=>e.classList.remove('actual','elegido'));
};
for(const [id,k] of [['mas',1.35],['menos',1/1.35]]){
  const b=$('#btn-'+id);b.hidden=false;b.setAttribute('aria-label',b.title);
  b.onclick=()=>{
    if(vistaActual==='2d'){visor2d?.viewport.zoomBy(k);visor2d?.viewport.applyConstraints();}
    else if(mv.loaded){const r=mv.getCameraOrbit();mv.cameraOrbit=r.theta+'rad '+r.phi+'rad '+Math.max(.15,Math.min(5,r.radius/k))+'m'}
  };
}
// Medición horizontal en el plano proyectado, con vértices persistentes durante el zoom.
let midiendo=false,vertices=[],conMedida=null;
function medir(on){
  midiendo=on;vertices=[];$('#tramo').replaceChildren();
  $('#medicion').hidden=!on;pulsado($('#regla'),on);
  stage.classList.toggle('midiendo',on);
  if(!on)return;
  if(vistaActual!=='2d')cambiar('2d');
  avisar('');$('#medicion span').textContent='Toca el punto inicial';
  if(visor2d&&conMedida!==visor2d){
    conMedida=visor2d;
    for(const evt of ['animation','resize','update-viewport'])visor2d.addHandler(evt,dibujarTramo);
  }
}
function tomarMedida(ev){
  if(!midiendo)return false;
  ev.preventDefaultAction=true;
  const vp=visor2d.viewport;
  const im=vp.viewportToImageCoordinates(vp.pointFromPixel(ev.position,true));
  const [E,N]=deHoja(im.x/PXMM,im.y/PXMM);
  if(!dentro(E,N)){avisar('Elige un punto dentro del plano.');return true}
  if(vertices.length===2)vertices=[];
  vertices.push({im,E,N});dibujarTramo();
  const a=vertices[0];
  $('#medicion span').textContent=vertices.length===1?'Toca el punto final':'Distancia horizontal ≈ '+Math.hypot(E-a.E,N-a.N).toLocaleString('es-CO',{maximumFractionDigits:1})+' m';
  return true;
}
function dibujarTramo(){
  if(!midiendo||!vertices.length)return;
  const vp=visor2d.viewport;
  const pts=vertices.map(p=>vp.pixelFromPoint(vp.imageToViewportCoordinates(p.im),true));
  const d=pts.map(p=>p.x+','+p.y).join(' ');
  $('#tramo').innerHTML='<polyline points="'+d+'" stroke="#162d49" stroke-width="6"/><polyline points="'+d+'" stroke="#ffdc50" stroke-width="3" stroke-dasharray="8 3"/>'+pts.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="6" fill="#ffdc50" stroke="#122c46" stroke-width="3"/>').join('');
}
$('#regla').onclick=()=>{if(!eligiendo)medir(!midiendo)};
$('#medicion button').onclick=()=>medir(true);
$('#medicion button:last-child').onclick=()=>medir(false);
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(!$('#quien').hidden)$('#cancelar-nombre').click();
  else if(!$('#ed').hidden||!$('#anota').hidden)return;
  else if(midiendo)medir(false);
  else if(eligiendo)terminarEleccion();
  else avisar('');
});
function despejar2d(){
  const cajas=[$('.herr').getBoundingClientRect(),$('.modos').getBoundingClientRect()];
  const els=lista('.pt2d');
  for(const el of els){
    el.classList.remove('sin-texto');
    cajas.push(el.querySelector('i').getBoundingClientRect());
  }
  const marcas=els.map(e=>[e,e.querySelector('span')?.getBoundingClientRect()]);
  for(const [el,r] of marcas){
    if(!r||el.classList.contains('elegido'))continue;
    if(cajas.some(c=>r.right+1>c.left&&r.left-1<c.right&&r.bottom+1>c.top&&r.top-1<c.bottom))el.classList.add('sin-texto');
    else cajas.push(r);
  }
}
function anotarMedida(ctx,k){
  if(!midiendo||vertices.length!==2)return;
  const vp=visor2d.viewport;
  const [a,b]=vertices.map(p=>vp.pixelFromPoint(vp.imageToViewportCoordinates(p.im),true));
  ctx.save();ctx.scale(k,k);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  ctx.lineWidth=6;ctx.strokeStyle='#13293c';ctx.stroke();ctx.lineWidth=3;ctx.strokeStyle='#ffdc50';ctx.stroke();
  const txt=$('#medicion span').textContent;
  ctx.font='bold 13px Arial';const width=ctx.measureText(txt).width+16;
  const x=Math.max(4,Math.min((a.x+b.x-width)/2,ctx.canvas.width/k-width-4));
  const y=Math.max(4,Math.min((a.y+b.y)/2+12,ctx.canvas.height/k-30));
  ctx.fillStyle='#13293c';ctx.fillRect(x,y,width,26);ctx.fillStyle='white';ctx.fillText(txt,x+8,y+18);ctx.restore();
}

// Algunos equipos de campo admiten el plano, pero carecen de aceleración 3D.
function admiteWebGL(){
  try{
    const gl=document.createElement('canvas').getContext('webgl2');
    if(!gl)return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  }catch{return false}
}
function soloPlano(motivo){
  const activar=()=>{
    cambiar('2d');
    const boton=$('#m-3d');
    boton.title=motivo;
    boton.addEventListener('click',ev=>{
      ev.stopImmediatePropagation();avisar(motivo,'mal');
    },true);
    avisar(motivo);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',activar,{once:true});
  else activar();
}
if(admiteWebGL()){
  import('./lib/model-viewer.min.js').catch(()=>soloPlano('No se pudo cargar el visor 3D. Comprueba tu conexión y recarga la página.'));
}else{
  soloPlano('Se abrió el plano 2D. Para ver la maqueta, usa un navegador con WebGL 2 y aceleración gráfica.');
}
