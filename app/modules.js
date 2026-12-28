const $ = id => document.getElementById(id);
const query = values => new URLSearchParams(values).toString();
const text = (tag, value) => {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
};
const field = (form, name) => form.elements.namedItem(name).value.trim();

export function parseRollCsv(source) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const input = source.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (quoted) throw new Error('The CSV has an unclosed quotation mark.');
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  if (!rows.length) throw new Error('The CSV is empty.');
  const headers = rows.shift().map(value => value.trim().toLowerCase());
  const required = ['full_name','province','district','llg','ward'];
  if (new Set(headers).size !== headers.length || required.some(name => !headers.includes(name))) {
    throw new Error('CSV headers must be unique and include full_name, province, district, llg and ward.');
  }
  if (rows.length > 250000) throw new Error('Split this file before importing more than 250,000 rows.');
  return rows.map((values, index) => {
    if (values.length !== headers.length) throw new Error(`CSV row ${index + 2} has a different number of columns.`);
    const record = Object.fromEntries(headers.map((name, n) => [name, values[n].trim()]));
    if (required.some(name => !record[name])) throw new Error(`CSV row ${index + 2} has a missing required value.`);
    return {
      source_line: index + 2, full_name: record.full_name,
      province: record.province, district: record.district, llg: record.llg,
      ward: record.ward, village: record.village || null,
      source_reference: record.source_reference || null
    };
  });
}

export function householdMatches(person, household) {
  return !!household && ['household_ref','province','district','llg','ward','village']
    .every(key => person[key] === household[key]);
}

export function createModules(api, staff) {
  const controller = new AbortController();
  const signal = controller.signal;
  const admin = staff.role === 'admin';
  const state = { snapshotId: '', offset: 0, householdById: new Map() };
  const msg = (id, value) => { $(id).textContent = value; };
  const get = async (table, params = {}) => {
    const response = await api.request(`/rest/v1/${table}?${query(params)}`);
    return response.json();
  };
  const post = async (table, body, preferences = 'return=representation', conflict = '') => {
    const suffix = conflict ? `?${query({on_conflict:conflict})}` : '';
    const response = await api.request(`/rest/v1/${table}${suffix}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: preferences },
      body: JSON.stringify(body)
    });
    return preferences.includes('return=representation') ? response.json() : null;
  };
  const patch = async (table, id, body, key = 'id') => {
    const response = await api.request(`/rest/v1/${table}?${query({[key]:`eq.${id}`})}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(body)
    });
    return response.json();
  };
  const rpc = async (name, body) => {
    const response = await api.request(`/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    return response.json();
  };
  function scopeForm(form) {
    for (const key of ['province','district','llg','ward']) {
      const input = form.elements.namedItem(key);
      input.value = admin ? '' : staff[key];
      input.readOnly = !admin;
    }
  }
  scopeForm($('householdForm'));
  document.querySelectorAll('[data-admin]').forEach(node => { node.hidden = !admin; });

  async function households(reference = '') {
    const params = {select:'id,household_ref,province,district,llg,ward,village,created_at',order:'created_at.desc',limit:'100'};
    if (reference) params.household_ref = `eq.${reference}`;
    const rows = await get('awari_households', params);
    state.householdById = new Map(rows.map(row => [row.id, row]));
    const container = $('householdRows'); container.replaceChildren();
    const picker = $('householdSelect'); picker.replaceChildren(new Option('None selected',''));
    for (const row of rows) {
      const label = `${row.household_ref} • ${row.village}, ${row.ward}, ${row.llg}, ${row.district}`;
      const card = text('div', label); card.className = 'record'; container.append(card);
      picker.add(new Option(label,row.id));
    }
    if (!rows.length) container.textContent = 'No households recorded.';
  }
  $('householdSelect').addEventListener('change', event => {
    const household = state.householdById.get(event.target.value);
    if (!household) return;
    const form = $('personForm');
    for (const key of ['household_ref','province','district','llg','ward','village']) {
      form.elements.namedItem(key).value = household[key];
    }
  }, {signal});
  function validateHousehold(form) {
    const id = field(form,'household_id');
    if (!id) return;
    const household = state.householdById.get(id);
    const person = Object.fromEntries(['household_ref','province','district','llg','ward','village']
      .map(key => [key,field(form,key)]));
    if (!householdMatches(person,household)) {
      throw new Error('The selected household does not match the reference and location. Choose the household again or clear the selection.');
    }
  }
  $('householdLookupButton').addEventListener('click',()=>{
    households($('householdLookup').value.trim()).catch(error=>msg('saveMessage',error.message));
  },{signal});
  $('householdForm').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget;
    try {
      await post('awari_households', {
        household_ref:field(form,'household_ref'), village:field(form,'village'),
        province:field(form,'province'),district:field(form,'district'),
        llg:field(form,'llg'),ward:field(form,'ward'),created_by:api.session.user.id
      });
      form.reset(); scopeForm(form); await households(); msg('householdMessage','Household created.');
    } catch (error) { msg('householdMessage',error.message); }
  }, {signal});

  async function counts() {
    const rows = await rpc('awari_area_counts',{});
    const container = $('areaCounts'); container.replaceChildren();
    let total = 0;
    for (const row of rows) {
      total += Number(row.private_count);
      container.append(text('p',`${row.province} / ${row.district} / ${row.llg} / ${row.ward}: ${row.private_count} private records, ${row.photo_count} photos`));
    }
    if (!rows.length) container.textContent = 'No private registrations yet.';
    const totalNode = document.createElement('strong');
    totalNode.textContent = `Visible total: ${total}`;
    container.prepend(totalNode);
  }

  async function snapshots() {
    const rows = await get('awari_roll_snapshots',{select:'id,title,issuer,publication_date,state,expected_rows,source_sha256',order:'created_at.desc',limit:'50'});
    const container = $('snapshotRows'); container.replaceChildren();
    const picker = $('compareSnapshot'); picker.replaceChildren();
    $('snapshotCount').textContent = rows.filter(row=>row.state==='ready').length;
    for (const row of rows) {
      const card = document.createElement('div'); card.className='record';
      card.append(text('div',`${row.title} • ${row.issuer} • ${row.publication_date} • ${row.state} • expected rows: ${row.expected_rows}`));
      if (admin && row.state === 'staging') {
        const publish = text('button','Publish for comparison');
        publish.type='button';
        publish.addEventListener('click', async () => {
          try { await patch('awari_roll_snapshots',row.id,{state:'ready'}); await snapshots(); msg('rollMessage','Snapshot published for comparison.'); }
          catch (error) { msg('rollMessage',error.message); }
        },{signal});
        card.append(publish);
      }
      container.append(card);
      if (row.state === 'ready') picker.add(new Option(`${row.title} (${row.publication_date})`,row.id));
    }
    if (!rows.length) container.textContent='No roll snapshot imported.';
  }

  $('rollForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!admin) return;
    const form=event.currentTarget, button=form.querySelector('button[type=submit]');
    button.disabled=true;
    try {
      const file=form.elements.namedItem('file').files[0];
      if (!file || file.size > 25*1024*1024) throw new Error('Choose a CSV file under 25 MB.');
      const buffer=await file.arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',buffer);
      const checksum=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      const rows=parseRollCsv(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
      const existing=await get('awari_roll_snapshots',{select:'id,state,expected_rows',source_sha256:`eq.${checksum}`,limit:'1'});
      let id;
      if (existing.length) {
        if (existing[0].state==='ready') throw new Error('This exact source file is already published.');
        if (existing[0].expected_rows!==rows.length) throw new Error('Staging row count differs from this file.');
        id=existing[0].id;
      } else {
        const created=await post('awari_roll_snapshots',{
          title:field(form,'title'),issuer:field(form,'issuer'),
          publication_date:field(form,'publication_date'),
          source_url:field(form,'source_url')||null,use_basis:field(form,'use_basis'),
          source_sha256:checksum,expected_rows:rows.length,
          created_by:api.session.user.id
        });
        id=created[0].id;
      }
      for(let start=0;start<rows.length;start+=200){
        await post('awari_roll_rows',rows.slice(start,start+200).map(row=>({...row,snapshot_id:id})),
          'resolution=ignore-duplicates,return=minimal','snapshot_id,source_line');
        msg('rollMessage',`Staging ${Math.min(start+200,rows.length)} of ${rows.length} rows…`);
      }
      msg('rollMessage',`Staged ${rows.length} rows. Check the snapshot and publish it for comparison.`);
      await snapshots();
    } catch(error){msg('rollMessage',error.message);}
    finally{button.disabled=false;}
  },{signal});

  $('compareButton').addEventListener('click',async()=>{
    state.snapshotId=$('compareSnapshot').value;state.offset=0;
    await comparison().catch(error=>{$('comparisonRows').textContent=error.message;});
  },{signal});
  async function comparison() {
    if(!state.snapshotId){$('comparisonRows').textContent='Select a published snapshot.';return;}
    const rows=await rpc('awari_compare_snapshot',{selected_snapshot:state.snapshotId,page_limit:100,page_offset:state.offset});
    const container=$('comparisonRows');container.replaceChildren();
    container.append(text('p',`Showing records ${state.offset+1}–${state.offset+rows.length} from the visible private register.`));
    for(const row of rows) {
      const label=`${row.full_name} • ${row.ward} • ${row.result} (${row.match_count} exact roll rows)`;
      const card=text('div',label);card.className='record';container.append(card);
    }
    if(!rows.length)container.append(text('p','No more visible private records.'));
    const previous=text('button','Previous'),next=text('button','Next');
    previous.disabled=state.offset===0;next.disabled=rows.length<100;
    previous.addEventListener('click',()=>{state.offset=Math.max(0,state.offset-100);comparison();},{signal});
    next.addEventListener('click',()=>{state.offset+=100;comparison();},{signal});
    container.append(previous,next);
    const rollCounts=await rpc('awari_roll_area_counts',{selected_snapshot:state.snapshotId});
    container.append(text('h2','Published snapshot counts by visible ward'));
    for(const row of rollCounts)container.append(text('p',`${row.province} / ${row.district} / ${row.llg} / ${row.ward}: ${row.roll_count} roll rows`));
    container.append(text('p','Counts from different dates and boundaries may not be directly comparable. These are not vote forecasts.'));
  }

  async function reviews() {
    const rows=await get('awari_review_cases',{select:'id,person_id,kind,status,note,resolution_note,created_at',order:'created_at.desc',limit:'50'});
    const container=$('reviewRows');container.replaceChildren();
    for(const row of rows){
      const card=document.createElement('div');card.className='record';
      card.append(text('div',`${row.kind} • ${row.status} • ${row.person_id} • ${row.note}`));
      if(admin&&row.status==='open'){
        const button=text('button','Resolve');button.type='button';
        button.addEventListener('click',async()=>{
          const note=window.prompt('Record the review reason. Do not change the official roll.');
          if(!note?.trim())return;
          try{await patch('awari_review_cases',row.id,{status:'resolved',resolution_note:note.trim(),resolved_at:new Date().toISOString()});await reviews();}
          catch(error){msg('reviewMessage',error.message);}
        },{signal});
        card.append(button);
      }
      container.append(card);
    }
    if(!rows.length)container.textContent='No review cases.';
  }
  $('reviewForm').addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget;
    try{
      await post('awari_review_cases',{
        person_id:field(form,'person_id'),kind:field(form,'kind'),
        note:field(form,'note'),created_by:api.session.user.id
      });
      form.reset();await reviews();msg('reviewMessage','Review case opened.');
    }catch(error){msg('reviewMessage',error.message);}
  },{signal});

  if(admin){
    async function areas(){
      const rows=await get('awari_areas',{select:'id,province,district,llg,ward,village,active',order:'province.asc',limit:'200'});
      $('areaRows').replaceChildren(...rows.map(row=>{const node=text('p',`${row.province} / ${row.district} / ${row.llg} / ${row.ward} / ${row.village||'—'}`);return node;}));
    }
    $('areaForm').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;
      try{await post('awari_areas',{
        province:field(form,'province'),district:field(form,'district'),
        llg:field(form,'llg'),ward:field(form,'ward'),village:field(form,'village')||null
      });form.reset();await areas();msg('areaMessage','Area added.');}
      catch(error){msg('areaMessage',error.message);}
    },{signal});
    async function staffRows(){
      const rows=await get('awari_staff',{select:'user_id,role,province,district,llg,ward,active',order:'created_at.desc',limit:'100'});
      const container=$('staffRows');container.replaceChildren();
      for(const row of rows){
        const card=document.createElement('div');card.className='record';
        card.append(text('div',`${row.user_id} • ${row.role} • ${row.active?'active':'disabled'} • ${row.ward||'all areas'}`));
        if(row.user_id!==api.session.user.id){
          const toggle=text('button',row.active?'Disable':'Enable');
          toggle.type='button';
          toggle.addEventListener('click',async()=>{
          try{await patch('awari_staff',row.user_id,{active:!row.active},'user_id');await staffRows();}
            catch(error){msg('staffMessage',error.message);}
          },{signal});
          card.append(toggle);
        }
        container.append(card);
      }
    }
    $('staffForm').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;
      try{
        const role=field(form,'role');
        const row={user_id:field(form,'user_id'),role,active:true,
          province:role==='admin'?null:field(form,'province'),
          district:role==='admin'?null:field(form,'district'),
          llg:role==='admin'?null:field(form,'llg'),
          ward:role==='admin'?null:field(form,'ward')};
        if(role==='officer'&&['province','district','llg','ward'].some(k=>!row[k]))
          throw new Error('An officer needs all four area fields.');
        await post('awari_staff',row);form.reset();await staffRows();msg('staffMessage','Staff access assigned.');
      }catch(error){msg('staffMessage',error.message);}
    },{signal});
    async function audit(){
      const rows=await get('awari_audit',{select:'person_id,actor_id,event,occurred_at',order:'occurred_at.desc',limit:'100'});
      $('auditRows').replaceChildren(...rows.map(row=>text('p',`${row.occurred_at} • ${row.event} • person ${row.person_id} • actor ${row.actor_id}`)));
    }
    areas().catch(error=>msg('areaMessage',error.message));
    staffRows().catch(error=>msg('staffMessage',error.message));
    audit().catch(error=>{$('auditRows').textContent=error.message;});
  }
  const load=async()=>{
    const results=await Promise.allSettled([households(),counts(),snapshots(),reviews()]);
    const failures=results.filter(result=>result.status==='rejected');
    if(failures.length) $('staffLabel').textContent +=
      ` • ${failures.length} module(s) could not load: ${failures[0].reason.message}`;
  };
  return {load,households,counts,snapshots,reviews,validateHousehold,dispose:()=>controller.abort()};
}
