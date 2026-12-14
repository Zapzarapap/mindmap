'use strict';
const $=s=>document.querySelector(s);
const KEY='astwerk.v1';
const ST={offen:['○','Offen','#e4e4e1'],arbeit:['◐','In Arbeit','#ffdf80'],fertig:['✓','Erledigt','#a9e3a4'],blockiert:['✕','Blockiert','#f7a19a']};
const LATE=['!','Überfällig','#f7a19a'];
const CATS=['#4b5563','#2563eb','#7c3aed','#db2777','#c2410c','#0f766e','#7c5a14'];
const SHAPES={pille:['Pille','999px'],weich:['Weich','14px'],eckig:['Eckig','2px'],oval:['Oval','50%']};

const uid=()=>Math.random().toString(36).slice(2,10);
const mk=(text='')=>({id:uid(),text,status:'offen',due:'',who:'',note:'',color:'',shape:'',collapsed:false,dx:0,dy:0,children:[]});
const blank=()=>({title:'Neues Projekt',root:mk('Projektziel'),ideas:[]});

/* Daten prüfen (Import und gespeicherter Stand) */
function clean(d){
  if(!d||typeof d!=='object'||!d.root)throw Error('Keine Astwerk-Datei');
  const seen=new Set(),str=(v,n=500)=>typeof v==='string'?v.slice(0,n):'';
  const id=v=>{let i=str(v,40);if(!i||seen.has(i))i=uid();seen.add(i);return i};
  const node=(n,depth)=>{if(!n||depth>40)throw Error('Ungültige Struktur');return{
    id:id(n.id),text:str(n.text),status:Object.hasOwn(ST,n.status)?n.status:'offen',
    due:/^\d{4}-\d\d-\d\d$/.test(n.due)?n.due:'',who:str(n.who,80),note:str(n.note,5000),
    color:CATS.includes(n.color)?n.color:'',shape:Object.hasOwn(SHAPES,n.shape)?n.shape:'',
    collapsed:!!n.collapsed,dx:+n.dx||0,dy:+n.dy||0,
    children:(Array.isArray(n.children)?n.children:[]).map(c=>node(c,depth+1))}};
  return{title:str(d.title,120),root:node(d.root,0),
    ideas:(Array.isArray(d.ideas)?d.ideas:[]).map(i=>({id:id(i&&i.id),text:str(i&&i.text)})).filter(i=>i.text)};
}

let data,sel,editing=null,focus=null,view={x:0,y:0,k:1},undo=[],redo=[],pickIdea=null,listOn=false,whoFilter='';
try{const s=localStorage.getItem(KEY);data=s?clean(JSON.parse(s)):blank()}
catch(e){try{localStorage.setItem(KEY+'.defekt',localStorage.getItem(KEY))}catch(_){}data=blank()}
sel=data.root.id;

function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3500)}
function save(){try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){toast('Speichern fehlgeschlagen – bitte JSON exportieren!')}}
function change(fn){undo.push(JSON.stringify(data));if(undo.length>100)undo.shift();redo=[];fn();save();render();follow()}
// Rutscht der ausgewählte Punkt (oder ein direkter Unterpunkt) aus dem Bild, wird neu eingepasst
function follow(){const s=$('#stage'),ids=[sel,...current().children.map(c=>c.id)];
  if(boxes.some(b=>{if(!ids.includes(b.n.id))return false;
    const x=view.x+b.x*view.k,y=view.y+b.y*view.k,w=b.w*view.k/2,h=b.h*view.k/2;
    return x-w<0||x+w>s.clientWidth||y-h<0||y+h>s.clientHeight}))fit()}
function travel(from,to){if(!from.length)return;editing=null;to.push(JSON.stringify(data));data=JSON.parse(from.pop());save();render();follow()}

function find(id,n=data.root,p=null){if(n.id===id)return{n,p};for(const c of n.children){const r=find(id,c,n);if(r)return r}return null}
const current=()=>find(sel)?.n||data.root;
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const late=n=>n.due&&n.due<today()&&n.status!=='fertig';
const look=n=>late(n)?LATE:ST[n.status];
const fmt=d=>d.split('-').reverse().join('.');
function leaves(n){if(!n.children.length)return[n.status==='fertig'?1:0,1];return n.children.map(leaves).reduce((a,b)=>[a[0]+b[0],a[1]+b[1]],[0,0])}

/* Layout */
const ctx=document.createElement('canvas').getContext('2d');
function wrap(text,font,max){
  ctx.font=font;const out=[];let line='';
  for(let w of (text||'…').split(/\s+/).filter(Boolean)){
    while(ctx.measureText(w).width>max){let i=1;while(i<w.length&&ctx.measureText(w.slice(0,i+1)).width<=max)i++;if(line){out.push(line);line=''}out.push(w.slice(0,i));w=w.slice(i)}
    const t=line?line+' '+w:w;
    if(line&&ctx.measureText(t).width>max){out.push(line);line=w}else line=t;
  }
  if(line)out.push(line);return out.length?out:['…'];
}
let boxes=[],links=[];
function measure(n,depth,color){
  const isRoot=n===data.root,font=(isRoot?'700 19px':'14px')+' system-ui,sans-serif';
  const c=n.color||color,lines=wrap(n.text,font,220),sub=[];
  if(n.children.length){const[a,b]=leaves(n);sub.push(`${a}/${b} erledigt`)}
  const meta=[n.who&&wrap(n.who,'11px system-ui',150)[0],n.due&&'bis '+fmt(n.due),n.note&&'✎'].filter(Boolean).join(' · ');
  if(meta)sub.push(meta);
  const first=look(n)[0]+' '+lines[0];
  ctx.font=font;let w=Math.max(...[first,...lines.slice(1)].map(t=>ctx.measureText(t).width));
  ctx.font='11px system-ui,sans-serif';w=Math.max(w,...sub.map(t=>ctx.measureText(t).width));
  const b={n,font,color:c||CATS[0],lines:[first,...lines.slice(1)],sub,depth,w:Math.ceil(w)+38,h:lines.length*20+sub.length*15+20};
  if(n.shape==='oval'){b.w=Math.ceil(b.w*1.25);b.h=Math.ceil(b.h*1.3)}
  b.kids=n.collapsed?[]:n.children.map(k=>measure(k,depth+1,c));
  b.th=Math.max(b.h,b.kids.reduce((s,k)=>s+k.th+14,-14));
  return b;
}
function place(b,x,cy,dir,ox,oy){
  ox+=b.n.dx;oy+=b.n.dy;b.x=x+ox;b.y=cy+oy;b.dir=dir;boxes.push(b);
  let y=cy-(b.kids.reduce((s,k)=>s+k.th+14,-14))/2;
  for(const k of b.kids){place(k,x+dir*(b.w/2+60+k.w/2),y+k.th/2,dir,ox,oy);links.push([b,k]);y+=k.th+14}
}
function layout(){
  boxes=[];links=[];
  const top=(focus&&find(focus)?.n)||(focus=null,data.root);
  const r=measure(top,0,'');r.x=0;r.y=0;r.dir=0;boxes.push(r);
  const right=[],left=[];let hr=0,hl=0;
  for(const k of r.kids){if(hr<=hl){right.push(k);hr+=k.th+14}else{left.push(k);hl+=k.th+14}}
  for(const[list,h,dir]of[[right,hr,1],[left,hl,-1]]){
    let y=-(h-14)/2;
    for(const k of list){place(k,dir*(r.w/2+70+k.w/2),y+k.th/2,dir,0,0);links.push([r,k]);y+=k.th+14}
  }
}
const curve=([a,b])=>{const s=b.dir,x1=a.x+s*a.w/2,x2=b.x-s*b.w/2,m=(x1+x2)/2;return[x1,a.y,m,a.y,m,b.y,x2,b.y]};

/* Darstellung */
function el(tag,props={},...kids){const e=document.createElement(tag);Object.assign(e,props);e.append(...kids);return e}
function render(){
  if(!find(sel))sel=data.root.id;
  if(document.activeElement!==$('#title'))$('#title').value=data.title;
  layout();
  const nodes=$('#nodes');nodes.textContent='';
  for(const b of boxes){
    const n=b.n,d=el('div',{className:'node'+(n===data.root?' root':'')+(n.id===sel?' sel':'')});
    d.dataset.id=n.id;d.title=n.note;
    Object.assign(d.style,{left:b.x-b.w/2+'px',top:b.y-b.h/2+'px',width:b.w+'px',height:b.h+'px',background:look(n)[2],borderColor:b.color,
      borderRadius:SHAPES[n.shape||'weich'][1],display:'flex',flexDirection:'column',justifyContent:'center',padding:'0'});
    if(editing===n.id){
      const i=el('input',{value:n.text,placeholder:'Name'});i.style.cssText='width:100%;min-width:150px';
      i.onkeydown=e=>{e.stopPropagation();if(e.isComposing)return;
        if(e.key==='Enter'){e.preventDefault();endEdit(i.value)}
        else if(e.key==='Escape')endEdit(n.text)
        else if(e.key==='Tab'){e.preventDefault();endEdit(i.value);addChild()}};
      i.onblur=()=>{if(editing===n.id&&i.isConnected)endEdit(i.value)};
      i.onpointerdown=e=>e.stopPropagation();
      d.append(i);
    }else{
      d.append(el('div',{textContent:b.lines.join('\n')}));
      if(b.sub.length)d.append(el('small',{textContent:b.sub.join('\n')}));
    }
    nodes.append(d);
    if(n.children.length&&b.depth){
      const t=el('div',{className:'tog',textContent:n.collapsed?'+':'–'});
      t.style.left=b.x+b.dir*(b.w/2+12)-10+'px';t.style.top=b.y-10+'px';
      t.onpointerdown=e=>e.stopPropagation();t.onclick=()=>change(()=>n.collapsed=!n.collapsed);
      nodes.append(t);
    }
  }
  const svg=$('#edges');svg.textContent='';
  for(const l of links){const c=curve(l),p=document.createElementNS('http://www.w3.org/2000/svg','path');
    p.setAttribute('d',`M${c[0]} ${c[1]}C${c.slice(2).join(' ')}`);p.setAttribute('fill','none');p.setAttribute('stroke',l[1].color);p.setAttribute('stroke-width','2.5');svg.append(p)}
  const inp=nodes.querySelector('input');if(inp){inp.focus();inp.select()}
  renderIdeas();renderPanel();renderLegend();if(listOn)renderList();applyView();
}
function endEdit(v){
  const id=editing;editing=null;const f=find(id);
  if(f&&f.n.text!==v.trim())change(()=>f.n.text=v.trim());else render();
}
function renderIdeas(){
  const box=$('#ideas');box.textContent='';
  for(const i of data.ideas){
    const x=el('i',{textContent:'×',title:'Verwerfen'});
    x.onpointerdown=e=>e.stopPropagation();x.onclick=()=>change(()=>data.ideas=data.ideas.filter(j=>j.id!==i.id));
    const c=el('div',{className:'idea'+(pickIdea===i.id?' sel':'')},i.text,x);
    c.onpointerdown=e=>drag(e,c,target=>{
      if(target)attach(i.id,target)},()=>{pickIdea=pickIdea===i.id?null:i.id;renderIdeas()});
    box.append(c);
  }
  $('#count').textContent=data.ideas.length?`(${data.ideas.length})`:'';
  $('#count2').textContent=`${data.ideas.length} im Parkplatz`;
}
function renderLegend(){
  const l=$('#legend');l.textContent='';
  const[a,b]=leaves(data.root);
  for(const[s,t,c]of[...Object.values(ST),LATE]){const e=el('span',{textContent:`${s} ${t}`});e.style.background=c;l.append(e)}
  if(data.root.children.length){const e=el('span',{textContent:`Gesamt: ${a}/${b} (${Math.round(a/b*100)} %)`});e.style.background='#fff';l.append(e)}
}
function renderPanel(){
  const p=$('#panel'),n=current();p.textContent='';
  const field=(label,tag,key,props={})=>{
    const i=el(tag,props);i.value=n[key];i.onchange=()=>{const f=find(n.id);if(f)change(()=>f.n[key]=i.value.trim())};
    p.append(el('label',{},label,i));return i};
  p.append(el('h3',{textContent:'Ausgewählter Punkt'}));
  field('Name','input','text');
  const status=el('div',{className:'row'});
  Object.entries(ST).forEach(([k,[s,t,c]],i)=>{const b=el('button',{textContent:`${s} ${t}`,title:'Taste '+(i+1)});b.style.cssText=`background:${c};flex:1 0 45%;${n.status===k?'border:2px solid #1f2a24;font-weight:700':''}`;b.onclick=()=>setStatus(k);status.append(b)});
  p.append(status);
  field('Deadline','input','due',{type:'date'});
  const who=field('Verantwortlich','input','who');who.setAttribute('list','people');
  p.append(el('datalist',{id:'people'},...people().map(v=>el('option',{value:v}))));
  field('Notiz','textarea','note',{rows:3});
  p.append(el('h3',{textContent:'Kategorie (Rahmen, vererbt)'}));
  const cols=el('div',{className:'row'});
  for(const c of ['',...CATS]){const b=el('button',{className:'sw'+(n.color===c?' on':''),title:c?'Farbe':'wie Oberpunkt'});b.style.background=c||'repeating-linear-gradient(45deg,#fff 0 4px,#ccc 4px 8px)';b.onclick=()=>change(()=>current().color=c);cols.append(b)}
  p.append(cols,el('h3',{textContent:'Form'}));
  const sh=el('div',{className:'row'});
  for(const[k,[t]]of Object.entries(SHAPES)){const b=el('button',{textContent:t,className:(n.shape||'weich')===k?'on':''});b.onclick=()=>change(()=>current().shape=k);sh.append(b)}
  p.append(sh,el('h3',{textContent:'Aktionen'}));
  const act=el('div',{className:'row'});
  for(const[t,f]of[['+ Unterpunkt',addChild],['+ Nachbar',addSibling],[focus?'Alles zeigen':'Ast fokussieren',toggleFocus],['Zurück in Parkplatz',park],['Löschen',remove]]){const b=el('button',{textContent:t});b.style.flex='1 0 45%';b.onclick=f;act.append(b)}
  p.append(act);
}
const all=(n=data.root,path=[])=>[{n,path},...n.children.flatMap(c=>all(c,[...path,n.text]))];
const people=()=>[...new Set(all().map(x=>x.n.who).filter(Boolean))].sort();
function renderList(){
  const l=$('#list');l.textContent='';
  const pick=el('select',{},el('option',{value:'',textContent:'Alle Personen'}),...people().map(v=>el('option',{value:v,textContent:v})));
  if(!people().includes(whoFilter))whoFilter='';
  pick.value=whoFilter;pick.onchange=()=>{whoFilter=pick.value;renderList()};
  l.append(el('div',{className:'bar'},el('h2',{textContent:'Was steht an?'}),el('span',{className:'sp'}),pick));
  const rows=all().filter(({n})=>n!==data.root&&n.status!=='fertig'&&(!n.children.length||n.due)&&(!whoFilter||n.who===whoFilter))
    .sort((a,b)=>(a.n.due||'9999').localeCompare(b.n.due||'9999'));
  const body=el('tbody');
  for(const{n,path}of rows){
    const[s,t,c]=look(n),chip=el('span',{className:'chip',textContent:`${s} ${t}`});chip.style.background=c;
    const tr=el('tr',{},el('td',{textContent:n.due?fmt(n.due):'ohne Termin'}),el('td',{textContent:n.text||'…'}),el('td',{textContent:path.slice(1).join(' › ')}),el('td',{textContent:n.who||'–'}),el('td',{},chip));
    tr.onclick=()=>{sel=n.id;render()};
    if(n.id===sel)tr.style.background='#e8efff';
    body.append(tr);
  }
  l.append(rows.length?el('table',{},el('thead',{},el('tr',{},...['Termin','Aufgabe','Bereich','Wer','Status'].map(t=>el('th',{textContent:t})))),body):el('p',{textContent:'Nichts offen.',style:'text-align:center'}));
}

/* Aktionen */
function addChild(){const n=current(),c=mk();editing=c.id;change(()=>{n.collapsed=false;n.children.push(c);sel=c.id})}
function addSibling(){const{n,p}=find(sel);if(!p||n.id===focus)return addChild();const c=mk();editing=c.id;change(()=>{p.children.splice(p.children.indexOf(n)+1,0,c);sel=c.id})}
function setStatus(s){change(()=>current().status=s)}
function remove(){const{n,p}=find(sel);if(!p)return toast('Das Hauptziel kann nicht gelöscht werden.');
  change(()=>{const i=p.children.indexOf(n);p.children.splice(i,1);sel=(p.children[i]||p.children[i-1]||p).id});toast('Gelöscht – Strg+Z macht es rückgängig.')}
function park(){const{n,p}=find(sel);if(!p)return;if(n.children.length)return toast('Nur Punkte ohne Unterpunkte können zurück.');
  change(()=>{p.children.splice(p.children.indexOf(n),1);if(n.text)data.ideas.push({id:n.id,text:n.text});sel=p.id})}
function attach(ideaId,targetId){const i=data.ideas.find(j=>j.id===ideaId),f=find(targetId);if(!i||!f)return;pickIdea=null;
  change(()=>{data.ideas=data.ideas.filter(j=>j!==i);const c=mk(i.text);f.n.children.push(c);f.n.collapsed=false;sel=targetId})}
function move(id,targetId){const a=find(id),t=find(targetId);if(!a.p||find(targetId,a.n))return render();
  change(()=>{a.p.children.splice(a.p.children.indexOf(a.n),1);a.n.dx=a.n.dy=0;t.n.children.push(a.n);t.n.collapsed=false})}
function toggleFocus(){focus=focus?null:sel;render();fit()}

/* Ziehen: Ideenkarten und Punkte */
function drag(e,elem,onDrop,onClick,onFree){
  if(e.button)return;e.preventDefault();
  if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();
  const sx=e.clientX,sy=e.clientY;let ghost=null,over=null;
  const move=ev=>{
    if(!ghost&&Math.hypot(ev.clientX-sx,ev.clientY-sy)<6)return;
    if(!ghost){ghost=el('div',{className:'idea ghost',textContent:elem.classList.contains('node')?find(elem.dataset.id).n.text||'…':elem.firstChild.textContent});document.body.append(ghost)}
    ghost.style.left=ev.clientX+8+'px';ghost.style.top=ev.clientY+8+'px';
    over?.classList.remove('drop');
    over=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.node')||null;
    if(over===elem)over=null;over?.classList.add('drop');
  };
  const up=ev=>{
    removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);
    if(!ghost){if(ev.type==='pointerup')onClick();return}
    ghost.remove();over?.classList.remove('drop');
    if(ev.type!=='pointerup')return;
    if(over)onDrop(over.dataset.id);
    else if(onFree&&document.elementFromPoint(ev.clientX,ev.clientY)?.closest('#stage'))onFree((ev.clientX-sx)/view.k,(ev.clientY-sy)/view.k);
  };
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}
const stage=$('#stage');
stage.addEventListener('pointerdown',e=>{
  if(e.target.closest('#list,#presIn,.tog'))return;
  const nodeEl=e.target.closest('.node');
  if(nodeEl){
    const id=nodeEl.dataset.id;
    drag(e,nodeEl,t=>move(id,t),()=>{
      if(pickIdea)return attach(pickIdea,id);
      const now=Date.now(),dbl=drag.last===id&&now-drag.at<400;drag.last=id;drag.at=now;
      sel=id;if(dbl)editing=id;render();
    },(dx,dy)=>{const f=find(id);if(f.p&&id!==focus)change(()=>{f.n.dx+=dx;f.n.dy+=dy})});
    return;
  }
  e.preventDefault();document.activeElement?.blur();
  const sx=e.clientX-view.x,sy=e.clientY-view.y;
  const mv=ev=>{view.x=ev.clientX-sx;view.y=ev.clientY-sy;applyView()};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);
});
function applyView(){$('#world').style.transform=`translate(${view.x}px,${view.y}px) scale(${view.k})`}
function bounds(){const m=40;return[Math.min(...boxes.map(b=>b.x-b.w/2))-m,Math.min(...boxes.map(b=>b.y-b.h/2))-m,Math.max(...boxes.map(b=>b.x+b.w/2))+m,Math.max(...boxes.map(b=>b.y+b.h/2))+m]}
function fit(){
  const[a,b,c,d]=bounds(),W=stage.clientWidth,H=stage.clientHeight,pres=document.body.classList.contains('pres'),top=pres?70:0,bot=50;
  view.k=Math.max(.15,Math.min(pres?2.2:1.2,W/(c-a),(H-top-bot)/(d-b)));
  view.x=W/2-(a+c)/2*view.k;view.y=top+(H-top-bot)/2-(b+d)/2*view.k;applyView();
}
stage.addEventListener('wheel',e=>{
  if(e.target.closest('#list'))return;e.preventDefault();
  const r=stage.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const k=Math.max(.15,Math.min(3,view.k*Math.exp(-e.deltaY*.0015)));
  view.x=x-(x-view.x)*k/view.k;view.y=y-(y-view.y)*k/view.k;view.k=k;applyView();
},{passive:false});

/* Ansichten, Dateien */
function present(on){
  document.body.classList.toggle('pres',on);
  if(on){showList(false);document.documentElement.requestFullscreen?.().catch(()=>{});$('#ideaIn2').focus()}
  else if(document.fullscreenElement)document.exitFullscreen();
  setTimeout(fit,150);
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('pres'))present(false);else setTimeout(fit,100)});
function showList(on){listOn=on;$('#list').hidden=!on;$('#bList').classList.toggle('on',on);$('#bMap').classList.toggle('on',!on);if(on)renderList()}
function download(name,blob){const a=el('a',{href:URL.createObjectURL(blob),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
const fname=()=>(data.title.replace(/[^\p{L}\p{N} _-]/gu,'').trim()||'astwerk');
function png(){
  const[a,b,c,d]=bounds(),s=Math.min(2,8000/(c-a),8000/(d-b));
  const cv=el('canvas',{width:(c-a)*s,height:(d-b)*s}),g=cv.getContext('2d');
  g.fillStyle='#f6f5f1';g.fillRect(0,0,cv.width,cv.height);g.scale(s,s);g.translate(-a,-b);g.lineWidth=2.5;
  for(const l of links){const p=curve(l);g.strokeStyle=l[1].color;g.beginPath();g.moveTo(p[0],p[1]);g.bezierCurveTo(...p.slice(2));g.stroke()}
  g.textAlign='center';g.textBaseline='middle';
  for(const x of boxes){
    const shape=x.n.shape||'weich';g.beginPath();
    if(shape==='oval')g.ellipse(x.x,x.y,x.w/2,x.h/2,0,0,7);
    else g.roundRect(x.x-x.w/2,x.y-x.h/2,x.w,x.h,Math.min(x.h/2,{pille:999,weich:14,eckig:2}[shape]));
    g.fillStyle=look(x.n)[2];g.fill();g.strokeStyle=x.color;g.lineWidth=3;g.stroke();
    let y=x.y-(x.lines.length*20+x.sub.length*15)/2;
    g.fillStyle='#1f2a24';g.font=x.font;for(const t of x.lines){g.fillText(t,x.x,y+10);y+=20}
    g.font='11px system-ui,sans-serif';for(const t of x.sub){g.fillText(t,x.x,y+8);y+=15}
  }
  cv.toBlob(bl=>download(fname()+'.png',bl));
}
$('#bExport').onclick=()=>download(fname()+'.json',new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
$('#bImport').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const d=clean(JSON.parse(await f.text()));change(()=>{data=d;sel=d.root.id;focus=null});fit();toast('Importiert – Strg+Z holt den alten Stand zurück.')}
  catch(err){toast('Import fehlgeschlagen: keine gültige Astwerk-Datei.')}
};
$('#bNew').onclick=()=>{if(confirm('Neues leeres Projekt beginnen? Exportiere das aktuelle vorher, wenn du es behalten willst.')){change(()=>{data=blank();sel=data.root.id;focus=null});fit()}};
$('#title').onchange=e=>change(()=>data.title=e.target.value.trim());
for(const i of [$('#ideaIn'),$('#ideaIn2')])i.onkeydown=e=>{
  if(e.key==='Escape'){if(document.body.classList.contains('pres'))i.blur();return}
  if(e.key!=='Enter'||e.isComposing)return;const t=i.value.trim();if(!t)return;i.value='';change(()=>data.ideas.push({id:uid(),text:t}));
};
$('#bUndo').onclick=()=>travel(undo,redo);$('#bRedo').onclick=()=>travel(redo,undo);
$('#bFit').onclick=()=>{showList(false);fit()};
$('#bArrange').onclick=()=>{change(()=>all().forEach(({n})=>n.dx=n.dy=0));fit()};
$('#bMap').onclick=()=>showList(false);$('#bList').onclick=()=>showList(true);
$('#bPres').onclick=()=>present(true);$('#bExit').onclick=()=>present(false);
$('#bPng').onclick=png;
$('#bHelp').onclick=()=>$('#help').hidden=false;$('#bClose').onclick=()=>$('#help').hidden=true;

addEventListener('keydown',e=>{
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){
    if(k==='z'){e.preventDefault();e.shiftKey?travel(redo,undo):travel(undo,redo)}
    if(k==='y'){e.preventDefault();travel(redo,undo)}
    return;
  }
  if(e.altKey)return;
  if(k==='escape'){
    if(!$('#help').hidden)$('#help').hidden=true;else if(pickIdea){pickIdea=null;renderIdeas()}
    else if(focus)toggleFocus();else if(listOn)showList(false);else if(document.body.classList.contains('pres'))present(false);
    return;
  }
  if(!$('#help').hidden)return;
  // Buttons behalten Enter/Leertaste nicht: Tasten gelten immer der Map
  const act={tab:addChild,enter:addSibling,f2:()=>{editing=sel;render()},delete:remove,backspace:remove,
    '1':()=>setStatus('offen'),'2':()=>setStatus('arbeit'),'3':()=>setStatus('fertig'),'4':()=>setStatus('blockiert'),
    ' ':()=>{const n=current();if(n.children.length&&n!==data.root)change(()=>n.collapsed=!n.collapsed)},
    p:()=>present(!document.body.classList.contains('pres')),f:toggleFocus,
    i:()=>$(document.body.classList.contains('pres')?'#ideaIn2':'#ideaIn').focus()}[k];
  if(act){e.preventDefault();act();return}
  if(k.startsWith('arrow')){
    e.preventDefault();
    const a=boxes.find(b=>b.n.id===sel);if(!a)return;
    const[vx,vy]={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
    let best,score=1e9;
    for(const b of boxes){const dx=b.x-a.x,dy=b.y-a.y,along=dx*vx+dy*vy,side=Math.abs(dx*vy-dy*vx);
      if(along>5){const s=along+side*3;if(s<score){score=s;best=b}}}
    if(best){sel=best.n.id;render()}
  }
});

render();fit();

/* Offline + Update-Hinweis */
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
  let reloading=false,asked=false;
  navigator.serviceWorker.register('sw.js').then(reg=>{
    const offer=w=>{$('#update').hidden=false;$('#bReload').onclick=()=>{asked=true;w.postMessage('skip')}};
    if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
    reg.onupdatefound=()=>{const w=reg.installing;w.onstatechange=()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)offer(w)}};
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(asked&&!reloading){reloading=true;location.reload()}});
}
