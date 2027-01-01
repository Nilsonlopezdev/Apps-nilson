const $=s=>document.querySelector(s);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
let T=load("ag.tareas",[]),theme=load("ag.tema","dark"),tab="hoy",edit=null,sel,q="",fc="Todas",tm,back,sw=false;
const CATS=["Personal","Trabajo","Proyectos","Casa"];
function toast(msg,undo){back=undo;const x=$("#toast");x.innerHTML=`<span>${msg}</span>`+(undo?'<button data-a="undo">Deshacer</button>':"");x.hidden=false;clearTimeout(tm);tm=setTimeout(()=>x.hidden=true,4500)}
function next(f,rep){const d=new Date(f+"T12:00");if(rep=="mensual"){const n=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);d.setDate(Math.min(n,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}else d.setDate(d.getDate()+(rep=="semanal"?7:1));return iso(d)}
function done(t){const before=JSON.stringify(T);t.ok=!t.ok;
 if(t.ok){navigator.vibrate&&navigator.vibrate(30);party();if(t.f&&t.rep&&t.rep!="no"&&!t.sig){t.sig=1;T.push({...t,id:""+Date.now(),f:next(t.f,t.rep),ok:false,sig:0})}
  toast(T.some(x=>x.f==today()&&!x.ok)?"Hecha ✓":"¡Todo listo por hoy! 👻",()=>T=JSON.parse(before))}}
function tomorrow(t){const old=t.f,d=new Date();d.setDate(d.getDate()+1);t.f=iso(d);toast("Pasada a mañana",()=>T.find(x=>x.id==t.id).f=old)}
const save=()=>{window.Sync&&Sync.cambio();programar();try{localStorage.setItem("ag.tareas",JSON.stringify(T));localStorage.setItem("ag.tema",JSON.stringify(theme))}catch(e){}};
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const today=()=>iso(new Date());sel=today();
const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const nice=f=>new Date(f+"T12:00").toLocaleDateString("es",{weekday:"long",day:"numeric",month:"long"});
const col={alta:"var(--red)",media:"var(--amber)",baja:"var(--blue)"};
const sort=a=>[...a].sort((x,y)=>(x.f+(x.h||"99")).localeCompare(y.f+(y.h||"99")));
const card=t=>`<div class="card task ${t.ok?"done":""}" style="--c:${col[t.p]}"><button class="chk" data-a="ok" data-id="${t.id}" aria-label="Marcar">${t.ok?"✓":""}</button><div data-a="edit" data-id="${t.id}"><b>${esc(t.t)}</b><br><span class="muted">${t.f?t.f.slice(8)+"/"+t.f.slice(5,7):"Sin fecha"}${t.h?" · "+t.h:""} · ${esc(t.cat)}${t.rep&&t.rep!="no"?" · ↻ "+t.rep:""}</span></div>${t.ok?"":`<button class="ico" data-a="focus" data-id="${t.id}" aria-label="Enfocar">⏱</button>`}${!t.ok&&t.f&&t.h?`<a class="ico" href="${gcal(t)}" target="_blank" rel="noopener" aria-label="Recordar en el calendario">🔔</a>`:""}${t.f?"":`<button class="ico" data-a="hoy" data-id="${t.id}">Hoy</button>`}<button data-a="del" data-id="${t.id}" aria-label="Borrar">✕</button></div>`;
const list=(title,a)=>a.length?`<div class="head">${title}</div>`+sort(a).map(card).join(""):"";
const head=(a,b)=>`<div class="sec"><div><span class="brand">Gengario</span><h1>${a}</h1><div class="muted">${b}</div></div><img src="img/${tab=="hoy"?mood()[0]:({semana:"pixel",nueva:"nueva",mas:"todas"})[tab]}.webp" alt=""></div>`;
function results(){const a=T.filter(t=>(fc=="Todas"||t.cat==fc)&&t.t.toLowerCase().includes(q.toLowerCase()));return list("Pendientes",a.filter(t=>!t.ok&&t.f))+list("Algún día",a.filter(t=>!t.ok&&!t.f))+list("Hechas",a.filter(t=>t.ok))||'<p class="muted">Sin resultados.</p>'}
let F=null,wl,shown,ac,px=innerWidth/2,py=innerHeight/2;
document.addEventListener("pointerup",e=>{px=e.clientX;py=e.clientY},true);
function party(){try{ac=ac||new AudioContext();ac.resume();[520,780].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.08;o.frequency.value=f;g.gain.setValueAtTime(.08,t);g.gain.exponentialRampToValueAtTime(.001,t+.2);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.2)})}catch(e){}
 if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
 for(let i=0;i<16;i++){const d=document.createElement("i"),a=i/16*6.28,m=40+Math.random()*60;d.className="p";d.style.cssText=`left:${px}px;top:${py}px;background:${["#EE3A6C","#9B6BFF","#fff","#45E39A"][i%4]}`;document.body.append(d);d.animate([{transform:"none",opacity:1},{transform:`translate(${Math.cos(a)*m}px,${Math.sin(a)*m}px) scale(.2)`,opacity:0}],{duration:600,easing:"ease-out"}).onfinish=()=>d.remove()}}
function mood(){const d=T.filter(t=>t.f==today());if(T.some(t=>t.f&&t.f<today()&&!t.ok))return["hoy","Gengar está serio: hay atrasadas 😠"];if(!d.length)return["marca","Gengar está dormido 💤"];return d.every(t=>t.ok)?["risa","Gengar está feliz 😁"]:["pixel","Gengar te está mirando 👀"]}
function gcal(t){const a=new Date(t.f+"T"+t.h),z=new Date(+a+18e5),u=d=>d.toISOString().replace(/[-:]|\.\d{3}/g,"");return"https://calendar.google.com/calendar/render?action=TEMPLATE&text="+encodeURIComponent(t.t)+"&dates="+u(a)+"/"+u(z)}
function lock(){navigator.wakeLock?.request("screen").then(w=>{if(F&&F.end)wl=w;else w.release()}).catch(()=>{})}
function quit(){F=null;wl?.release().catch(()=>{});wl=null;document.fullscreenElement&&document.exitFullscreen();$("#fx").hidden=true}
function paint(){const x=$("#fx"),t=T.find(y=>y.id==F.id),left=F.end?Math.max(0,Math.ceil((F.end-Date.now())/1e3)):F.min*60,over=F.end&&!left;x.hidden=false;
 x.innerHTML=`<img src="img/${over?"fin":"hoy"}.webp" alt=""><b>${esc(t.t)}</b><time>${String(left/60|0).padStart(2,"0")}:${String(left%60).padStart(2,"0")}</time>`+
 (!F.end?`<div class="chips">${[5,15,25,50].map(m=>`<button class="${m==F.min?"on":""}" data-a="min" data-id="${m}">${m} min</button>`).join("")}</div><button class="btn" data-a="go">Empezar</button>`:over?'<b>¡Tiempo!</b><button class="btn" data-a="fin">Terminé la tarea</button>':`<span class="muted">No sueltes el enfoque.${F.out?" Te saliste "+F.out+" veces 👀":""}</span>`)+
 `<button class="btn s" data-a="quit">${over?"Cerrar":"Salir"}</button>`}
setInterval(()=>{if(F&&F.end&&!F.rang){if(Date.now()>=F.end){F.rang=1;navigator.vibrate&&navigator.vibrate([300,100,300])}paint()}},500);
document.addEventListener("visibilitychange",()=>{if(!F||!F.end||F.rang)return;if(document.hidden)F.out++;else{lock();paint()}});
function remind(){const n=new Date(),h=n.toTimeString().slice(0,5),t=T.find(t=>t.f==today()&&t.h&&t.h<=h&&!t.ok&&!t.av);if(t){t.av=1;save();toast("🔔 "+esc(t.t)+" ("+t.h+")");navigator.vibrate&&navigator.vibrate(200)}}
setInterval(remind,20000);
function leer(txt,hoy){
 const M=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"],S=["domingo","lunes","martes","miercoles","jueves","viernes","sabado"];
 const base=new Date(hoy+"T12:00"),Y=base.getFullYear(),m=base.getMonth(),iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
 const mas=n=>{const d=new Date(base);d.setDate(d.getDate()+n);return d};
 const plano=txt.toLowerCase().replace(/[áéíóúñ]/g,c=>"aeioun"["áéíóúñ".indexOf(c)]);
 const valida=(y,mm,n)=>{const d=new Date(y,mm,n,12);return d.getMonth()==((mm%12)+12)%12&&d.getDate()==n?d:null};
 const A="(?:^|\\s+)",Z="(?=$|\\s|[,.])",P="(?:(?:para|hasta)\\s+)?";
 const reglas=[
  [P+"(?:el\\s+)?algun dia",()=>""],
  [P+"(?:el\\s+)?pasado manana",()=>mas(2)],
  [P+"(?:el\\s+)?(?:manana|(?:al\\s+)?dia siguiente)",()=>mas(1)],
  [P+"hoy",()=>base],
  [P+"(?:el\\s+)?(\\d{1,2})\\s+de\\s+("+M.join("|")+"|setiembre)(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}))?",x=>{const mm=x[2]=="setiembre"?8:M.indexOf(x[2]),n=+x[1];if(x[3])return valida(+x[3],mm,n);const d=valida(Y,mm,n);return d&&iso(d)>=hoy?d:valida(Y+1,mm,n)}],
  ["(?:para el|para|el)\\s+(?:dia\\s+)?(\\d{1,2})(?!\\s*(?:de\\s|[:/.]\\d|%))",x=>{const n=+x[1];if(n<1||n>31)return null;for(let i=n<base.getDate()?1:0;i<4;i++){const d=valida(Y,m+i,n);if(d)return d}return null}],
  ["(?<!(?:^|\\s)(?:a|las|la))(?<=\\S)\\s+(\\d{1,2})$",x=>{const n=+x[1];if(n<1||n>31)return null;for(let i=n<base.getDate()?1:0;i<4;i++){const d=valida(Y,m+i,n);if(d)return d}return null}],
  ["(?:para\\s+el|este|el)\\s+("+S.slice().join("|")+")",x=>mas((S.indexOf(x[1])-base.getDay()+7)%7||7)]];
 for(const[re,fn]of reglas){const x=new RegExp(re.startsWith("(?<")?re:A+re+Z).exec(plano);if(!x)continue;const d=fn(x);if(d===null)continue;
  const t=(txt.slice(0,x.index)+txt.slice(x.index+x[0].length)).replace(/^[\s,.]+|[\s,.]+$/g,"");if(!t)continue;
  return{t,f:d===""?"":iso(d),dicho:true}}
 return{t:txt,f:hoy,dicho:false}}
/* En el APK: notificaciones del celular para las tareas con fecha y hora, aunque la app esté cerrada. */
const NOTI=window.Capacitor?.isNativePlatform?.()?window.Capacitor.Plugins.LocalNotifications:null;
let cola=Promise.resolve();
function programar(){if(!NOTI)return;cola=cola.then(async()=>{
 let p=await NOTI.checkPermissions();if(p.display!="granted")p=await NOTI.requestPermissions();if(p.display!="granted")return;
 const viejas=(await NOTI.getPending()).notifications;if(viejas.length)await NOTI.cancel({notifications:viejas.map(n=>({id:n.id}))});
 const nuevas=sort(T.filter(t=>!t.ok&&t.f&&t.h&&new Date(t.f+"T"+t.h)>new Date())).slice(0,60).map(t=>({id:Number(t.id)%2147483647,title:"Gengario",body:t.t+" ("+t.h+")",schedule:{at:new Date(t.f+"T"+t.h),allowWhileIdle:true}}));
 if(nuevas.length)await NOTI.schedule({notifications:nuevas})}).catch(()=>{})}
function render(){
 document.documentElement.dataset.t=theme;let h="";
 if(tab=="hoy"){const d=T.filter(t=>t.f==today()),n=d.filter(t=>t.ok).length,late=T.filter(t=>t.f&&t.f<today()&&!t.ok);
  const p=d.length?Math.round(n/d.length*100):0;
  h=head("Hoy",nice(today())+"<br>"+mood()[1]+(d.length?` · ${n}/${d.length}<div class="bar"><i style="width:${p}%"></i></div>`:""))+`<form class="quick" id="qf"><input class="field" name="t" placeholder="Anota rápido… (ej: pagar luz el 25)" maxlength="120" required><button class="btn" aria-label="Agregar">＋</button></form>`+(d.length&&n==d.length&&!late.length?'<div class="card win"><img src="img/risa.webp" alt=""><b>¡Todo listo por hoy!</b></div>':"")+list("Atrasadas",late)+list("Para hoy",d)+(d.length||late.length?'<p class="muted">Desliza → para completar, ← para pasar a mañana.</p>':'<p class="muted">Nada pendiente. Anota algo arriba.</p>')}
 if(tab=="semana"){const m=new Date(sel+"T12:00"),y=m.getFullYear(),k=m.getMonth(),hueco=(new Date(y,k,1).getDay()+6)%7,dias=new Date(y,k+1,0).getDate();
  let c=[..."LMMJVSD"].map(x=>`<small>${x}</small>`).join("")+"<span></span>".repeat(hueco);
  for(let i=1;i<=dias;i++){const f=iso(new Date(y,k,i,12));c+=`<button class="${f==sel?"on":""} ${f==today()?"hoy":""} ${T.some(t=>t.f==f&&!t.ok)?"has":""}" data-a="day" data-id="${f}">${i}<i></i></button>`}
  h=head("Calendario",nice(sel))+`<div class="card"><div class="mes"><button data-a="mon" data-id="-1" aria-label="Mes anterior">‹</button><b>${m.toLocaleDateString("es",{month:"long"})} ${y}</b><button data-a="mon" data-id="1" aria-label="Mes siguiente">›</button></div><div class="cal">${c}</div></div>`+(list("Este día",T.filter(t=>t.f==sel))||'<p class="muted">Día libre.</p>')+'<button class="btn" data-a="tab" data-id="nueva">＋ Agregar en este día</button>'}
 if(tab=="nueva"){const t=T.find(x=>x.id==edit)||{t:"",f:tab&&sel,h:"",p:"media",cat:"Personal",rep:"no"};
  const op=(a,v)=>a.map(x=>`<option ${x==v?"selected":""}>${x}</option>`).join("");
  h=head(edit?"Editar":"Nueva","¿Qué hay que hacer?")+`<form class="card" id="f"><input class="field" name="t" placeholder="Ej: llamar al cliente" required maxlength="120" value="${esc(t.t)}"><input class="field" type="date" name="f" aria-label="Fecha (vacía: algún día)" value="${t.f}"><input class="field" type="time" name="h" value="${t.h}"><p class="muted">Sin fecha = lista “Algún día”. Con fecha y hora puedes usar 🔔.</p><select class="field" name="p" aria-label="Prioridad">${op(["alta","media","baja"],t.p)}</select><select class="field" name="cat" aria-label="Categoría">${op(CATS,t.cat)}</select><label class="muted">Repetir</label><select class="field" name="rep">${op(["no","diaria","semanal","mensual"],t.rep||"no")}</select><button class="btn">Guardar</button></form>`}
 if(tab=="mas"){h=head("Todas",T.filter(t=>!t.ok).length+" pendientes")+`<input class="field" id="q" placeholder="Buscar…" value="${esc(q)}"><div class="chips">${["Todas",...CATS].map(c=>`<button class="${c==fc?"on":""}" data-a="cat" data-id="${c}">${c}</button>`).join("")}</div><div id="res">${results()}</div><button class="btn s" data-a="theme">Cambiar modo día/noche</button>${window.Sync?Sync.tarjeta():""}<div class="head">Copia de seguridad</div><textarea class="field" id="bk" rows="3" placeholder="Aquí sale o se pega la copia" style="padding:10px 14px"></textarea><button class="btn s" data-a="exp">Copiar mis tareas</button><button class="btn s" data-a="imp">Restaurar desde el cuadro</button>`}
 $("#v").className=shown!=tab?"in":"";shown=tab;$("#v").innerHTML=h;
 const N=$("#n"),claves=["hoy","semana","nueva","mas"];
 if(!N.firstChild)N.innerHTML='<span class="burbuja"></span>'+[["hoy","Hoy","M3 11l9-8 9 8M5 10v10h14V10"],["semana","Calendario","M4 6h16v15H4zM4 11h16M8 3v5M16 3v5"],["nueva","Nueva","M12 5v14M5 12h14"],["mas","Todas","M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"]].map(([k,l,p])=>`<button data-a="tab" data-id="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>${l}</button>`).join("");
 N.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x.dataset.id==tab));
 const B=N.firstChild,i=claves.indexOf(tab);if(B.dataset.i!=i){if(B.dataset.i!=null&&!matchMedia("(prefers-reduced-motion:reduce)").matches)B.animate([{transform:"scale(1)"},{transform:"scale(1.35,.7)"},{transform:"scale(.85,1.18)"},{transform:"scale(1)"}],{duration:450});B.dataset.i=i;B.style.setProperty("--i",i)}
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(!b)return;const{a,id}=b.dataset,t=T.find(x=>x.id==id);
 if(a=="tab"){tab=id;edit=null}if(sw){sw=false;return}if(a=="ok")done(t);if(a=="hoy")t.f=today();
 if(a=="focus"){F={id,min:25,end:0,out:0};paint();return}
 if(a=="min"){F.min=+id;paint();return}
 if(a=="go"){F.end=Date.now()+F.min*6e4;document.documentElement.requestFullscreen?.().catch(()=>{});lock();paint();return}
 if(a=="quit"){quit();return}
 if(a=="fin"){const x=T.find(y=>y.id==F.id);quit();if(x&&!x.ok)done(x)}if(a=="undo"){back();$("#toast").hidden=true}
 if(a=="cat")fc=id;
 if(a=="exp"){const x=$("#bk");x.value=JSON.stringify(T);x.select();navigator.clipboard?.writeText(x.value).then(()=>toast("Copiado"),()=>toast("Selecciona y copia el texto"));return}
 if(a=="imp"){try{const n=JSON.parse($("#bk").value);if(!Array.isArray(n)||!n.every(x=>x&&/^\d+$/.test(x.id)&&typeof x.t=="string"&&/^(\d{4}-\d\d-\d\d)?$/.test(x.f)&&typeof x.cat=="string"&&(!x.h||/^\d\d:\d\d$/.test(x.h))&&(!x.rep||["no","diaria","semanal","mensual"].includes(x.rep))))throw 0;const old=T;T=n;toast("Copia restaurada",()=>T=old)}catch(e){toast("Esa copia no es válida");return}}if(a=="edit"){edit=id;tab="nueva"}
 if(a=="del"){const before=T;T=T.filter(x=>x!=t);toast("Borrada",()=>T=before)}
 if(a=="day")sel=id;if(a=="mon"){const d=new Date(sel+"T12:00");d.setDate(1);d.setMonth(d.getMonth()+ +id);sel=iso(d);if(sel.slice(0,7)==today().slice(0,7))sel=today()}
 if(a=="theme")theme=theme=="dark"?"light":"dark";save();render()});
document.addEventListener("input",e=>{if(e.target.id=="q"){q=e.target.value;$("#res").innerHTML=results()}});
let sx,sy,el;
document.addEventListener("pointerdown",e=>{sw=false;el=e.target.closest(".task");sx=e.clientX;sy=e.clientY});
document.addEventListener("pointermove",e=>{if(el&&Math.abs(e.clientX-sx)>Math.abs(e.clientY-sy))el.style.transform=`translateX(${Math.max(-110,Math.min(110,e.clientX-sx))}px)`});
document.addEventListener("pointercancel",()=>{if(el)el.style.transform="";el=null});
document.addEventListener("pointerup",e=>{if(!el)return;const dx=e.clientX-sx,t=T.find(x=>x.id==el.querySelector("[data-id]").dataset.id);el.style.transform="";el=null;
 if(Math.abs(dx)<80)return;sw=true;if(dx>0){if(!t.ok)done(t)}else if(!t.ok)tomorrow(t);save();render()});
document.addEventListener("submit",e=>{e.preventDefault();if(e.target.id=="lf")return Sync.entrar(e.target);const d=Object.fromEntries(new FormData(e.target));d.t=d.t.trim();if(!d.t)return;
 if(e.target.id=="qf"){const x=leer(d.t,today());T.push({t:x.t,f:x.f,h:"",p:"media",cat:"Personal",rep:"no",id:""+Date.now(),ok:false});if(x.f)sel=x.f;save();render();if(x.dicho&&x.f!=today())toast(x.f?"Anotada para el "+esc(nice(x.f))+(x.f.slice(0,4)!=today().slice(0,4)?" de "+x.f.slice(0,4):""):"Guardada en Algún día (en Todas)");return}
 if(!edit&&d.f==e.target.elements.f.defaultValue){const x=leer(d.t,today());if(x.dicho){d.t=x.t;d.f=x.f;if(x.f!=today())toast(x.f?"Anotada para el "+esc(nice(x.f)):"Guardada en Algún día (en Todas)")}}
 const t=T.find(x=>x.id==edit);if(t&&(t.f!=d.f||t.h!=d.h))t.av=0;t?Object.assign(t,d):T.push({...d,id:""+Date.now(),ok:false});if(d.f)sel=d.f;edit=null;tab=!d.f?"mas":d.f==today()?"hoy":"semana";save();render()});
render();remind();programar();
Sync.iniciar({leer:()=>T,poner:n=>T=n,guardar:save,pintar:()=>{const a=document.activeElement;if(tab!="nueva"&&!F&&!(a&&/INPUT|TEXTAREA/.test(a.tagName)))render()},render,esc,toast});
