import { createAtlas } from './atlas.js';
const $=id=>document.getElementById(id);
const code=device=>device?'AWARI-'+String(device.number).padStart(3,'0'):'Unassigned';
const line=(root,tag,text)=>{const el=document.createElement(tag);el.textContent=text;root.append(el);return el};
const place=a=>[a.ward,a.llg,a.district,a.province].join(' / ');
const stamp=t=>new Date(t).toLocaleString();
const notice=text=>$('fieldNotice').textContent=text;
export const matchArea=(rows,device,person)=>rows.find(a=>a.active && a.device_id===device &&
  ['province','district','llg','ward'].every(k=>a[k].trim().toLowerCase()===person[k].trim().toLowerCase()));
export function totals(rows){
  return rows.filter(a=>a.active).reduce((r,a)=>{
    r.wards++;r.done+=Number(a.registrations>=a.target);
    r.saved+=Number(a.registrations);r.target+=Number(a.target);return r;
  },{wards:0,done:0,saved:0,target:0});
}
function plot(rows){
  const ctx=$('visitMap').getContext('2d');ctx.clearRect(0,0,800,480);
  const points=rows.map((r,i)=>({...r,n:i+1})).filter(r=>r.recorded_at);
  const xs=points.map(p=>Number(p.lng)),ys=points.map(p=>Number(p.lat));
  const lo=Math.min(142,...xs),hi=Math.max(143.55,...xs),south=Math.min(-6.35,...ys),north=Math.max(-5.15,...ys);
  const scale=Math.min(630/(hi-lo),365/(north-south));
  const x=n=>425+(n-(hi+lo)/2)*scale,y=n=>235-(n-(north+south)/2)*scale;
  ctx.font='17px sans-serif';ctx.fillStyle='#375365';ctx.strokeStyle='#c3d6dc';
  for(let i=0;i<=4;i++){
    const lat=south+(north-south)*i/4,lng=lo+(hi-lo)*i/4;
    ctx.beginPath();ctx.moveTo(x(lo),y(lat));ctx.lineTo(x(hi),y(lat));ctx.moveTo(x(lng),y(south));ctx.lineTo(x(lng),y(north));ctx.stroke();
    ctx.fillText(lat.toFixed(2)+'°',x(lo)-69,y(lat)+5);ctx.fillText(lng.toFixed(2)+'°',x(lng)-30,y(south)+28);
  }
  for(const [name,lat,lng] of [['Tari Airport',-5.845,142.94667],['Komo',-6.06528,142.85250]]){
    ctx.fillRect(x(lng)-3,y(lat)-3,6,6);ctx.fillText(name,x(lng)+8,y(lat)-6);
  }
  for(const p of points){
    ctx.fillStyle=p.registrations>=p.target?'#046851':'#a55310';
    ctx.beginPath();ctx.arc(x(p.lng),y(p.lat),15,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='white';ctx.textAlign='center';ctx.fillText(p.n,x(p.lng),y(p.lat)+6);ctx.textAlign='left';
  }
  ctx.fillStyle='#143d50';ctx.fillText(points.length?'Green: target reached     Amber: below target':'No reported GPS check-ins for this selection',25,26);
}
export async function fieldWorkspace(owner,client,count,geo,summary){
  const android=location.hostname==='appassets.androidplatform.net';
  let device=localStorage.getItem('awari.field.device');

  let data=await owner.fieldData('board')||{devices:[],rows:[]};
  let visits=await owner.fieldData('outbox')||[];
  let busy=false, again=false, timer, saving=Promise.resolve();
  const mine=()=>data.rows.filter(r=>r.device_id===device && r.active);
  const lookup=id=>data.devices.find(d=>d.id===id);
  const paintMap=createAtlas(summary,()=>data);
  function draw(){
    paintMap();
    const own=lookup(device);
    $('enlist').hidden=!!device;
    const choice=$('handsetChoice'),selected=choice.value;
    choice.replaceChildren(new Option('No link required',''));
    for(const d of data.devices)choice.add(new Option(code(d),d.id));
    if(lookup(selected))choice.value=selected;
    showIssues();
    $('deviceLabel').textContent=!device?'No phone linked for reporting':own?'This device: '+code(own):'Device registration pending connection';
    $('myDevice').textContent=own?code(own)+' • '+mine().length+' assigned wards. Matching registrations are credited automatically.':'No assignment loaded. Registrations still count in overall totals.';
    const picker=$('devices'),before=picker.value;picker.replaceChildren(new Option('Select device',''));
    for(const d of data.devices)picker.add(new Option(code(d),d.id));
    if(lookup(before))picker.value=before;
    const visit=$('visitArea'),old=visit.value;
    visit.replaceChildren();for(const a of mine())visit.add(new Option(a.officer+' • '+place(a),a.id));
    if(mine().some(a=>a.id===old))visit.value=old;
    $('visitControls').hidden=!mine().length;
    $('fieldTime').textContent=(data.at?'Last refreshed '+stamp(data.at):'Waiting for first update')+' • '+visits.length+' GPS check-ins pending on this device';
    const q=$('fieldSearch').value.trim().toLowerCase();
    const rows=data.rows.filter(a=>(a.active||$('closedAreas').checked) && [code(lookup(a.device_id)),a.officer,place(a)].join(' ').toLowerCase().includes(q));
    const t=totals(rows);$('wardCount').textContent=t.wards;$('achieved').textContent=t.done;$('fieldCount').textContent=t.saved+' / '+t.target;
    const list=$('allocations');list.replaceChildren();
    if(!rows.length)line(list,'p','No matching assignments.');
    rows.forEach((a,i)=>{
      const el=document.createElement('article');list.append(el);
      line(el,'strong',(i+1)+'. '+place(a));
      line(el,'div',code(lookup(a.device_id))+' • '+a.officer+(a.active?'':' • Closed'));
      line(el,'div',a.registrations+' / '+a.target+' confirmed • '+(100*a.registrations/a.target).toFixed(1)+'% • '+Math.max(0,a.target-a.registrations)+' remaining');
      const progress=line(el,'progress','');progress.max=a.target;progress.value=a.registrations;
      line(el,'small',a.recorded_at?'Last check-in '+stamp(a.recorded_at)+' • '+a.lat+', '+a.lng+' (±'+a.accuracy+' m)':'No GPS check-in');
      if(a.outside)line(el,'small',a.outside+' corrected outside this ward, excluded');
      if(a.active){
        line(el,'button','Edit target').onclick=async()=>{
          const target=Number(prompt('New registration target',a.target));
          if(Number.isSafeInteger(target)&&target>0)await patch(a,{target});
        };
        line(el,'button','Close assignment').onclick=async()=>{
          if(confirm('Close '+place(a)+' for '+a.officer+'? Keep the history. Refresh the phone before reassigning.'))await patch(a,{active:false});
        };
      }
    });
    plot(rows);
    const status=$('deviceStatus');status.replaceChildren();
    for(const d of data.devices){
      const stale=Date.now()-Date.parse(d.reported)>600000;
      const low=d.battery!=null && d.battery<=20;
      const officers=[...new Set(data.rows.filter(a=>a.active&&a.device_id===d.id).map(a=>a.officer))];
      const p=line(status,'p',code(d)+' • '+(officers.join(', ')||'Unassigned')+' • '+(d.battery==null?'Battery unknown':d.battery+'% battery')+(low?' • LOW':'')+' • '+d.pending+' pending • '+stamp(d.reported)+(stale?' • Stale report':''));
      if(low)p.className='low';
    }
  }
  const request=(path,options)=>client().request('/rest/v1/awari_'+path,options);
  const post=(path,obj,method='POST',prefer='return=minimal')=>request(path,{method,headers:{'Content-Type':'application/json',Prefer:prefer},body:JSON.stringify(obj)});
  async function patch(a,changes){
    try{await post('assignments?id=eq.'+a.id,changes,'PATCH');await refresh();}
    catch(e){notice('Assignment change failed. '+e.message);}
  }
  function saveVisits(){
    const snapshot=visits.slice();
    saving=saving.catch(()=>{}).then(()=>owner.fieldData('outbox',snapshot));return saving;
  }
  async function refresh(){
    if(busy){again=true;return;}
    clearTimeout(timer);
    if(!owner.key)return;
    if(!navigator.onLine || !client().session){notice('Showing the last saved assignments.');return;}
    busy=true;
    try{
      if(device){
        const battery=await navigator.getBattery?.().catch(()=>null);
        const level=typeof window.awariBattery==='number'?window.awariBattery:(!android && battery)?Math.round(battery.level*100):null;
        if(!lookup(device))await post('devices',{id:device},'POST','resolution=ignore-duplicates,return=minimal');
        await post('devices?id=eq.'+device,{battery:level,pending:count(),reported:new Date().toISOString()},'PATCH');
        for(const point of visits.slice()){
          await post('visits',point,'POST','resolution=ignore-duplicates,return=minimal');
          visits=visits.filter(v=>v.id!==point.id);await saveVisits();
        }
      }
      const read=async path=>{
        const result=[];
        for(;;){
          const page=await (await request(path+'&offset='+result.length+'&limit=500')).json();
          result.push(...page);if(page.length<500)return result;
        }
      };
      const [devices,rows,custody]=await Promise.all([read('devices?order=number'),read('coverage?order=active.desc,assigned_at.desc,id'),read('custody?order=issued_at.desc,id')]);
      if(!owner.key)return;
      data={devices,rows,custody,at:Date.now()};draw();await owner.fieldData('board',data);notice('');
    }catch(e){notice('Update pending. '+e.message);}
    finally{busy=false;if(owner.key && (again||visits.length))timer=setTimeout(refresh,again?500:60000);again=false;}
  }
  function showIssues(){
    const box=$('issues'),q=$('findIssue').value.trim().toLowerCase();
    box.replaceChildren();
    for(const row of data.custody||[]){
      if(row.returned_at&&!$('showReturns').checked)continue;
      const title=[row.asset,row.officer,row.login_id].join(' • ');
      if(!title.toLowerCase().includes(q))continue;
      const el=document.createElement('article');box.append(el);
      line(el,'strong',title);
      line(el,'small','Issued '+stamp(row.issued_at)+(row.device_id?' • '+code(lookup(row.device_id)):'')+(row.returned_at?' • Returned '+stamp(row.returned_at):''));
      if(!row.returned_at)line(el,'button','Record return').onclick=async()=>{
        if(!confirm('Record return of '+row.asset+' from '+row.officer+'? Ward assignments remain separate.'))return;
        try{
          await post('custody?id=eq.'+row.id,{returned_at:new Date().toISOString()},'PATCH');
          $('issueNote').textContent='Return recorded.';await refresh();
        }catch(e){$('issueNote').textContent=e.message;}
      };
    }
    if(!box.children.length)line(box,'p','No matching handovers.');
  }
  $('showReturns').onchange=showIssues;$('findIssue').oninput=showIssues;
  $('handover').onsubmit=async event=>{
    event.preventDefault();const form=event.currentTarget;
    const row=Object.fromEntries(new FormData(form));
    for(const key of ['asset','officer','login_id'])row[key]=row[key].trim();
    row.device_id=row.device_id||null;
    const btn=form.querySelector('button');btn.disabled=true;
    try{
      await post('custody',row);
      form.reset();$('issueNote').textContent='Handover recorded.';await refresh();
    }catch(e){$('issueNote').textContent=e.status===409?'Record the current holder’s return before reissuing this phone.':e.message;}
    finally{btn.disabled=false;}
  };
  $('enlist').onclick=()=>{if(!confirm('Link this phone for battery and sync reporting?'))return;device=crypto.randomUUID();localStorage.setItem('awari.field.device',device);draw();refresh();};
  $('fieldSearch').oninput=draw;$('closedAreas').onchange=draw;$('updateField').onclick=refresh;
  $('assignForm').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget;
    const values=Object.fromEntries(new FormData(form));values.officer=values.officer.trim();
    if(!values.ward || !values.officer || !values.device_id)return notice('Choose a device, officer and all four area levels.');
    if(mineFor(values.device_id).some(a=>a.officer!==values.officer))return notice('Close the previous officer’s assignments before handing over this device.');
    try{await post('assignments',values);form.reset();await refresh();}
    catch(e){notice(e.status===409?'This ward already has an active assignment.':e.message);}
  };
  function mineFor(id){return data.rows.filter(a=>a.active && a.device_id===id);}
  $('useWard').onclick=()=>{const a=mine().find(r=>r.id===$('visitArea').value);if(a)geo.setValues(a);};
  $('visit').onclick=async()=>{
    const id=$('visitArea').value, note=$('visitNote');
    if(!id || !confirm('Share this one GPS position, time and accuracy with Awari administrators for the selected assignment? It will be stored until uploaded and retained in visit history.'))return;
    $('visit').disabled=true;
    try{
      const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:30000,maximumAge:0}));
      const c=position.coords;
      const point={id:crypto.randomUUID(),assignment_id:id,recorded_at:new Date(position.timestamp).toISOString(),lat:+c.latitude.toFixed(4),lng:+c.longitude.toFixed(4),accuracy:Math.ceil(c.accuracy)};
      visits.push(point);await saveVisits();draw();note.textContent='Check-in recorded. See Field coverage for upload status.';refresh();
    }catch(e){note.textContent='Check-in unavailable. '+e.message;}
    finally{$('visit').disabled=false;}
  };
  draw();return {refresh,paintMap,match:person=>matchArea(data.rows,device,person),assigned:()=>mine().length>0};
}
