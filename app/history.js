// Historical returns only. Current counts are separate, aggregated by the server.
const $=id=>document.getElementById(id);
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'Unavailable';
const norm=s=>(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const equivalent={nationalcapital:'nationalcapitaldistrict',northern:'oro',tari:'taripori',korobalakekopiago:'korobakupiago',margarima:'magarima',markam:'markham',baiyermul:'mulbaiyer'};
const key=s=>equivalent[norm(s)]||norm(s);
export function matchArea(r,p,d,l){
 return (!p||key(r.province)===key(p))&&(!d||key(r.district)===key(d))&&(!l||norm(r.llg)===norm(l));
}
export const share=(v,n)=>Number.isInteger(v)&&n>0?(100*v/n).toFixed(2)+'%':'—';
function el(tag,t){const e=document.createElement(tag);if(t!=null)e.textContent=t;return e}
function options(e,list,title){
 const old=e.value;e.replaceChildren(new Option(title,''));
 for(const name of [...new Set(list.filter(Boolean))].sort())e.add(new Option(name,name));
 if(list.includes(old))e.value=old;
}
export function historyPanel(client){
 const box=$('electionHistory'),p=$('histProvince'),d=$('histDistrict'),l=$('histLlg'),kind=$('histKind'),output=$('histResults'),live=$('histCurrent'),find=$('histSearch'),msg=$('histNotice');
 let seats=[],areas=[],counts=null,stamp,seq=0;
 const get=async params=>(await client().request('/rest/v1/awari_results_2022?'+new URLSearchParams(params))).json();
 async function load(){
  const id=++seq;msg.textContent='Loading 2022 results…';output.replaceChildren();live.replaceChildren();
  try{
   const [s,a,c]=await Promise.all([get({select:'*',source_path:'like.anu/*',order:'seat.asc'}),get({select:'province,seat,district,llg,source_path,status',source_path:'not.like.anu/*',order:'source_path.asc',limit:1000}),client().request('/rest/v1/rpc/awari_dashboard_totals',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).catch(()=>null)]);
   if(id!==seq)return;
   if(s.length!==118||a.length!==921)throw Error('Historical returns unavailable.');
   seats=s;areas=a;counts=c;stamp=new Date().toLocaleString();options(p,seats.map(x=>x.province),'All Papua New Guinea');update();
  }catch(e){if(id===seq)msg.textContent='History requires a connection and an authorised login. Reconnect and refresh.'}
 }
 function update(){
  d.disabled=!p.value;
  options(d,p.value?seats.filter(x=>x.province===p.value).map(x=>x.district):[],'All districts');
  l.disabled=!d.value;
  options(l,d.value?areas.filter(x=>x.province===p.value&&x.district===d.value).map(x=>x.llg):[],'All LLGs');
  draw();
 }
 function current(){
  live.replaceChildren();
  if(!counts){live.textContent='Current registration totals unavailable.';return}
  const rows=counts.filter(r=>matchArea(r,p.value,d.value,l.value));
  live.append(el('strong',rows.length?fmt(rows.reduce((n,r)=>n+Number(r.total),0))+' synced private registrations':'No matching registration rows'),el('small','Retrieved '+stamp+'. Matches by area name. Boundaries and spellings may differ. Registrations are not votes.'));
  if(l.value){
   const details=el('details');details.append(el('summary','Current ward counts'));
   for(const r of rows)details.append(el('div',(r.ward||'Unspecified')+' · '+fmt(Number(r.total))));
   live.append(details,el('small','2022 ward returns unavailable. The historical figures below cover the LLG.'));
  }
 }
 async function draw(){
  const id=++seq;current();output.replaceChildren();
  const open=kind.value==='open';
  const match=x=>(!p.value||x.province===p.value)&&Boolean(x.seat.endsWith(' Open'))===open;
  let pool=seats.filter(x=>match(x)&&(!open||!d.value||x.district===d.value));
  const local=Boolean(l.value||(!open&&d.value));
  if(local){
   const a=areas.find(x=>match(x)&&x.district===d.value&&x.llg===l.value);
   if(!a){msg.textContent='No published return for this selection.';return}
   msg.textContent='Loading local return…';
   try{pool=await get({select:'*',source_path:'eq.'+a.source_path})}
   catch{if(id===seq)msg.textContent='Could not load the local return. Reconnect and retry.';return}
   if(id!==seq)return;
  }
  const q=find.value.trim().toLowerCase();
  let shown=0,total=0;
  for(const row of pool){
   const valid=row.status==='ok'&&row.formal>0;
   const all=[...row.candidates].sort((a,b)=>(b[2]??-1)-(a[2]??-1));
   const items=all.filter(v=>!q||[v[0],v[1]].join(' ').toLowerCase().includes(q));
   if(q&&!items.length)continue;
   shown++;total+=items.length;
   const card=el('details');card.open=pool.length===1||!!q;
   const winner=all.find(x=>x[4]);
   card.append(el('summary',[row.seat,local?row.district:'',row.llg,items.length+' candidates',winner?'Elected: '+winner[0]:''].filter(Boolean).join(' · ')));
   card.append(el('p',valid?fmt(row.formal)+' first preferences. Ranked by first preferences, before transfers.':'Incomplete or inconsistent return. Vote shares withheld.'));
   if(!valid&&local)card.append(el('p','Candidate counts withheld until the source can be reconciled.'));
   else for(const v of items){
    const rank=valid?all.findIndex(x=>x[2]===v[2])+1:null;
    const item=el('div');item.className='historicRow';
    item.append(el('strong',(rank?'#'+rank+'  ':'')+v[0]+(v[4]?' · Elected':'')),el('span',fmt(v[2])+'  '+(valid?share(v[2],row.formal):'')),el('small',(!v[1]||['nd','.'].includes(v[1])?'Party unavailable':v[1])+(!local&&Number.isInteger(v[3])?' · Final tally '+fmt(v[3]):'')));
    if(valid){const bar=el('progress');bar.max=row.formal;bar.value=v[2];bar.setAttribute('aria-label',v[0]+' first preferences');item.append(bar)}
    card.append(item);
   }
   const link=el('a',local?'PNGEC · preliminary return':'Terence Wood, ANU · PNG Election Results Database (2025)');
   link.href=local?'https://results.pngec.picl.co.uk/'+row.source_path:'https://pngelections.devpolicy.org/datasets/';link.target='_blank';link.rel='noopener noreferrer';card.append(link);
   if(!local){
    const ec=areas.find(a=>a.seat===row.seat&&a.source_path.includes('Election-'));
    if(ec){
     const original=el('a','PNGEC · preliminary seat return');
     original.href='https://results.pngec.picl.co.uk/'+ec.source_path;original.target='_blank';original.rel='noopener noreferrer';
     card.append(el('br'),original);
    }
   }
   output.append(card);
  }
  msg.textContent=shown?shown+(shown===1?' return · ':' returns · ')+total+' candidate entries · '+(local?'PNGEC preliminary figures':'ANU research dataset'):'No matching candidate entries.';
 }
 p.onchange=()=>{d.value=l.value='';update()};d.onchange=()=>{l.value='';update()};kind.onchange=l.onchange=draw;
 find.onchange=draw;$('histGo').onclick=draw;$('histReload').onclick=load;
 box.ontoggle=()=>{if(box.open&&!seats.length)load()};
}
