import {tally} from './api.js';
export const groups={admin:'Administrator',management:'Management',officer:'Voter Registration Team'};
export const levels=['province','district','llg','ward'];
export const matchesScope=(staff,person)=>staff?.active===true && staff.role==='officer' &&
  levels.every(k=>typeof person[k]==='string' && person[k].trim().length>0 &&
    (k==='ward' && Array.isArray(staff.wards) ? staff.wards.includes(person.ward) : person[k]===staff[k] || (k==='ward' && staff.ward===null)));
export const allowed=(role,tab)=>role==='admin'||(role==='management'&&tab==='summary')||
  (role==='officer'&&['summary','register','drafts','records','households','reviews'].includes(tab));
export const sameAccess=(before,after)=>!!after?.active && before?.user_id===after.user_id && before.role===after.role &&
  (after.role!=='officer'||(levels.every(k=>before[k]===after[k])&&JSON.stringify(before.wards??null)===JSON.stringify(after.wards??null)));
export async function rpc(api,name,body={}){
  const response=await api.request('/rest/v1/rpc/awari_'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return response.status===204?null:response.json();
}
export async function managementSummary(api){
  const rows=await rpc(api,'dashboard_totals'), groups={},wards={};
  for(const row of rows){
    tally(groups,row,Number(row.total));
    if(row.province?.trim().toLowerCase()==='hela'){
      const names=[row.district,row.llg,row.ward].map(n=>n.trim());
      const k=JSON.stringify(names.map(n=>n.toLowerCase()));
      wards[k]??={names,count:0};wards[k].count+=Number(row.total);
    }
  }
  return {groups,wards,at:Date.now()};
}
const $=id=>document.getElementById(id);
export function accessPanel(client,geo,refreshPeople){
  let users=[];
  const info=text=>$('grantNotice').textContent=text;
  const role=$('groupChoice'),accounts=$('accounts'),form=$('grantForm');
  const mode=$('areaMode');
  const choices=$('wardChoices'),search=$('wardFind');
  const selected=()=>Array.from(choices.querySelectorAll('input:checked'),box=>box.value);
  function filter(){
    const q=search.value.toLowerCase().trim();
    for(const label of choices.children)label.hidden=!label.textContent.toLowerCase().includes(q);
    $('wardCountSelected').textContent=choices.children.length?selected().length+' of '+choices.children.length+' selected':'Select the province, district and LLG first.';
  }
  function rebuild(values=[]){
    choices.replaceChildren();search.value='';
    const options=Array.from(form.elements.namedItem('ward').options,o=>o.value).filter(v=>v&&v!=='__awari_add_item__');
    for(const name of new Set([...options,...values])){
      const label=document.createElement('label'),box=document.createElement('input');
      label.className='choice';box.type='checkbox';box.value=name;box.checked=values.includes(name);
      label.append(box,document.createTextNode(name));choices.append(label);
    }
    filter();
  }
  for(const k of levels.slice(0,3))form.elements.namedItem(k).addEventListener('change',()=>rebuild());
  search.oninput=filter;choices.onchange=filter;
  $('clearWards').onclick=()=>{for(const box of choices.querySelectorAll('input'))box.checked=false;filter();};
  mode.onchange=scope;
  function scope(){
    $('specificWard').hidden=mode.value!=='ward';
    $('multipleWards').hidden=role.value!=='officer'||mode.value!=='multiple';
    $('wardScope').hidden=role.value!=='officer';
    $('saveGrant').disabled=!accounts.value||accounts.value===client().session.user.id;
  }
  async function choose(){
    const row=users.find(r=>r.uid===accounts.value);
    role.value=row?.access_role||'';
    mode.value=row?.wards?.length?'multiple':row?.access_role==='officer' && row.ward===null?'llg':'ward';
    $('enabledUser').checked=row?.access_role?row.enabled:true;
    await geo.setValues(row?.access_role==='officer'?row:{});
    rebuild(row?.wards||[]);scope();
  }
  accounts.onchange=choose;role.onchange=scope;
  async function load(selected=''){
    try{
      users=await rpc(client(),'users_scoped');
      accounts.replaceChildren(new Option('Select a login',''));$('roster').replaceChildren();
      for(const row of users){
        const self=row.uid===client().session.user.id;
        const option=new Option(row.email,row.uid);option.disabled=self;accounts.add(option);
        const p=document.createElement('p');
        p.textContent=[row.email,groups[row.access_role]||'Unassigned',row.enabled?'Active':'Disabled',row.access_role==='officer'?levels.map(k=>k==='ward'&&row.wards?row.wards.join(', '):row[k]??'All wards').join(' / '):'',self?'Your account':''].filter(Boolean).join(' • ');
        $('roster').append(p);
      }
      accounts.value=users.find(u=>u.email.toLowerCase()===selected.toLowerCase())?.uid||'';
      await choose();
    }catch(e){info(e.message);}
  }
  $('reloadAccounts').onclick=()=>load();
  $('makeLogin').onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,btn=f.querySelector('button');btn.disabled=true;
    const email=f.elements.email.value.trim();
    try{
      await client().request('/functions/v1/awari-create-user',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:f.elements.password.value})});
      f.reset();info('Login created. Choose a group and save access.');await load(email);
    }catch(error){info(error.message);}finally{btn.disabled=false;}
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const row=users.find(r=>r.uid===accounts.value);
    if(!row||row.uid===client().session.user.id)return;
    const area=Object.fromEntries(levels.map(k=>[k,form.elements.namedItem(k).value]));
    const entire=mode.value==='llg';
    if(role.value==='officer'){
      if(!area.province||!area.district||!area.llg)return info('Choose the province, district and LLG.');
      if(entire){area.all_wards=true;delete area.ward;}
      else if(mode.value==='multiple'){
        area.wards=selected();delete area.ward;
        if(area.wards.length<2)return info('Select two or more wards, or switch to Single ward.');
      }
      else if(!area.ward)return info('Select a ward or choose Entire LLG.');
    }
    const enabled=$('enabledUser').checked;
    const locationText=enabled && role.value==='officer'?' in '+[area.province,area.district,area.llg,entire?'ALL WARDS':area.wards?.join(', ')||area.ward].join(' / '):'';
    if(!confirm((enabled?'Grant '+groups[role.value]+' access to ':'Disable access for ')+row.email+locationText+'?'))return;
    $('saveGrant').disabled=true;
    try{
      await rpc(client(),'set_access',{account_id:row.uid,access_role:role.value,enabled,scope:role.value==='officer'?area:{}});
      info('Access updated for '+row.email);await load();
    }catch(error){info(error.message);}finally{scope();}
  };
  async function bin(){
    try{
      const rows=await rpc(client(),'removed');$('recycleBin').replaceChildren();
      if(!rows.length)$('recycleBin').textContent='No deleted registrations.';
      for(const row of rows){
        const p=document.createElement('p');p.textContent=row.full_name+' • '+row.ward+' ';
        const btn=document.createElement('button');btn.textContent='Restore';
        btn.onclick=()=>recycle(row,false);p.append(btn);$('recycleBin').append(p);
      }
    }catch(error){$('recordMessage').textContent=error.message;}
  }
  async function recycle(row,remove=true){
    if(!confirm((remove?'Move to deleted registrations: ':'Restore registration: ')+row.full_name+'?'))return;
    try{
      await rpc(client(),'recycle',{person:row.id,remove_record:remove});
      await Promise.all([refreshPeople(),bin()]);
    }catch(error){$('recordMessage').textContent=error.message;}
  }
  $('reloadBin').onclick=bin;
  return {load,recycle};
}
