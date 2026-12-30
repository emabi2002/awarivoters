import {tally} from './api.js';
export const groups={admin:'Administrator',management:'Management',officer:'Voter Registration Team'};
export const levels=['province','district','llg','ward'];
export const matchesScope=(staff,person)=>staff?.active===true && staff.role==='officer' &&
  levels.every(k=>typeof person[k]==='string' && person[k].trim().length>0 &&
    (person[k]===staff[k] || (k==='ward' && staff.ward===null)));
export const allowed=(role,tab)=>role==='admin'||(role==='management'&&tab==='summary')||
  (role==='officer'&&['summary','register','drafts','records','households','reviews'].includes(tab));
export const sameAccess=(before,after)=>!!after?.active && before?.user_id===after.user_id && before.role===after.role &&
  (after.role!=='officer'||levels.every(k=>before[k]===after[k]));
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
  mode.onchange=scope;
  function scope(){
    $('specificWard').hidden=mode.value==='llg';
    $('wardScope').hidden=role.value!=='officer';
    $('saveGrant').disabled=!accounts.value||accounts.value===client().session.user.id;
  }
  async function choose(){
    const row=users.find(r=>r.uid===accounts.value);
    role.value=row?.access_role||'';
    mode.value=row?.access_role==='officer' && row.ward===null?'llg':'ward';
    $('enabledUser').checked=row?.access_role?row.enabled:true;
    await geo.setValues(row?.access_role==='officer'?row:{});
    scope();
  }
  accounts.onchange=choose;role.onchange=scope;
  async function load(selected=''){
    try{
      users=await rpc(client(),'users');
      accounts.replaceChildren(new Option('Select a login',''));$('roster').replaceChildren();
      for(const row of users){
        const self=row.uid===client().session.user.id;
        const option=new Option(row.email,row.uid);option.disabled=self;accounts.add(option);
        const p=document.createElement('p');
        p.textContent=[row.email,groups[row.access_role]||'Unassigned',row.enabled?'Active':'Disabled',row.access_role==='officer'?levels.map(k=>row[k]??'All wards').join(' / '):'',self?'Your account':''].filter(Boolean).join(' • ');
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
      else if(!area.ward)return info('Select a ward or choose Entire LLG.');
    }
    const enabled=$('enabledUser').checked;
    const locationText=enabled && role.value==='officer'?' in '+[area.province,area.district,area.llg,entire?'ALL WARDS':area.ward].join(' / '):'';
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
