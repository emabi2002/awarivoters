// PNG National Statistics Office via UN OCHA. Simplified LLG polygons from
// https://services6.arcgis.com/C0HVLQJI37vYnazu/ArcGIS/rest/services/PNG_adm3_pop/FeatureServer/0
// x=(longitude-142)*500, y=(-latitude-5)*500. Labels are offset for small polygons.
export const outlines=[{"name":"Awi/Pori","p":[[289,174],[376,174],[376,292],[416,306],[408,323],[409,330],[403,333],[395,349],[397,356],[377,343],[372,343],[366,332],[330,294],[288,263],[289,174]],"c":[332,240],"llg":null,"label":[557,187]},{"name":"Hayapuga","p":[[416,445],[418,427],[414,410],[419,399],[419,391],[459,415],[466,443],[462,449],[461,460],[456,482],[452,555],[430,485],[392,462],[406,455],[416,445]],"c":[436,460],"llg":"Hayapuga","label":[201,500]},{"name":"Hulia","p":[[466,443],[484,440],[517,443],[564,470],[583,512],[584,649],[531,649],[489,624],[460,588],[452,555],[456,482],[461,460],[462,449],[466,443]],"c":[518,550],"llg":"Hulia","label":[643,652]},{"name":"Komo","p":[[316,454],[339,453],[344,458],[352,443],[374,452],[430,485],[452,555],[460,588],[489,624],[531,649],[548,667],[547,686],[453,625],[316,584],[316,454]],"c":[380,536],"llg":"Komo","label":[205,611]},{"name":"Lake Kopiago","p":[[166,-22],[172,-16],[173,-17],[175,-17],[179,-19],[184,-13],[189,-12],[191,-10],[191,-8],[192,-6],[192,-2],[198,1],[203,1],[204,2],[208,-1],[206,-3],[207,-4],[214,-5],[216,-7],[220,-13],[220,-14],[217,-15],[218,-19],[222,-21],[225,-24],[232,-22],[233,-18],[238,-16],[240,-17],[245,-14],[247,-15],[256,-14],[273,-6],[281,-2],[282,-2],[290,-6],[294,-8],[298,-8],[304,-6],[310,-3],[313,-2],[328,-8],[334,-8],[341,-6],[351,1],[354,1],[356,2],[358,5],[357,13],[363,18],[368,20],[376,19],[376,174],[289,174],[288,263],[245,263],[42,207],[47,202],[48,198],[60,190],[70,180],[72,179],[76,178],[81,173],[84,173],[85,172],[85,167],[89,163],[92,161],[101,160],[106,163],[110,163],[120,160],[122,161],[127,164],[130,165],[132,166],[135,166],[138,167],[148,166],[151,165],[154,162],[155,160],[153,157],[152,150],[155,139],[157,137],[158,135],[157,132],[154,128],[154,125],[156,119],[156,108],[160,104],[161,93],[159,89],[159,85],[151,76],[150,71],[146,69],[147,67],[144,62],[143,59],[144,51],[143,49],[146,45],[150,43],[155,42],[159,43],[161,44],[164,51],[164,-22],[166,-22]],"c":[254,88],"llg":"Lake Kupiago","label":[472,40]},{"name":"Lower Wage","p":[[583,579],[583,512],[667,508],[679,492],[679,490],[696,490],[697,533],[717,551],[692,547],[692,587],[675,578],[583,579]],"c":[636,544],"llg":"Lower Wage","label":[819,564]},{"name":"North Koroba","p":[[288,263],[330,294],[366,332],[372,343],[367,354],[371,369],[370,414],[352,443],[344,458],[339,453],[316,454],[313,454],[302,449],[291,442],[289,441],[288,440],[283,439],[279,436],[277,436],[275,436],[273,430],[271,430],[267,431],[265,428],[266,425],[266,421],[264,421],[32,236],[35,231],[34,224],[35,219],[38,215],[40,209],[42,207],[245,263],[288,263]],"c":[280,344],"llg":"North Koroba","label":[91,270]},{"name":"South Koroba","p":[[374,452],[352,443],[370,414],[371,369],[367,354],[372,343],[377,343],[397,356],[418,361],[419,399],[414,410],[418,427],[416,445],[406,455],[392,462],[374,452]],"c":[392,428],"llg":"South Koroba","label":[203,412]},{"name":"Tagali","p":[[416,306],[578,359],[578,381],[520,381],[519,398],[480,412],[459,415],[419,391],[418,361],[397,356],[395,349],[403,333],[409,330],[408,323],[416,306]],"c":[466,368],"llg":"Tagali","label":[658,285]},{"name":"Tari Urban","p":[[480,412],[479,435],[466,443],[459,415],[480,412]],"c":[470,424],"llg":"Tari","label":[812,348]},{"name":"Tebi","p":[[479,435],[480,412],[519,398],[520,381],[578,381],[564,470],[517,443],[484,440],[466,443],[479,435]],"c":[540,420],"llg":"Tebi","label":[820,410]},{"name":"Upper Wage","p":[[583,512],[564,470],[578,381],[578,359],[630,377],[673,437],[696,450],[696,490],[679,490],[679,492],[667,508],[583,512]],"c":[620,456],"llg":"Upper Wage","label":[815,484]}];
const $=id=>document.getElementById(id);
const norm=x=>String(x||'').trim().toLowerCase();
const key=xs=>JSON.stringify(xs.map(norm));
const names=a=>[a.district,a.llg,a.ward];
const add=(root,tag,value,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;el.textContent=value;root.append(el);return el;};
const fmt=n=>n==null?'—':n.toLocaleString();
const tone=n=>n==null?'toneX':'tone'+(n===0?0:n<25?1:n<100?2:n<250?3:4);
export function coverage(hela,summary,assignments=[]){
  const ready=!!summary?.wards,lookup=new Map(),groups=[];
  for(const d of hela.districts)for(const l of d.llgs){
    const group={district:d.district,llg:l.llg,n:ready?0:null,wards:[]};groups.push(group);
    for(const w of l.wards){
      const ward={name:w.ward,n:ready?0:null};group.wards.push(ward);
      lookup.set(key([d.district,l.llg,w.ward]),{ward,group});
    }
  }
  let total=0,extra=[];
  for(const r of Object.values(summary?.wards||{})){
    total+=r.count;
    const item=lookup.get(key(r.names));
    if(item){item.ward.n+=r.count;item.group.n+=r.count;}
    else extra.push(r);
  }
  for(const a of assignments){
    if(!a.active||norm(a.province)!=='hela')continue;
    const item=lookup.get(key(names(a)));if(item)item.ward.assignment=a;
  }
  return {groups,total:ready?total:null,extra,ready};
}
function svgEl(root,name,attrs={},label=''){
  const el=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  el.textContent=label;root.append(el);return el;
}
function map(groups,pick,active){
  const root=$('helaMap');root.replaceChildren();
  const svg=svgEl(root,'svg',{viewBox:'-15 -55 930 770',role:'group','aria-label':'Hela LLG registration counts'});
  const labels=[];
  for(const {p,name,c,llg,label} of outlines){
    const match=groups.find(g=>g.llg===llg),n=match?.n;
    const caption=name+' • '+fmt(n);
    const polygon=svgEl(svg,'polygon',{points:p.map(pair=>pair.join(',')).join(' '),class:tone(n)+(active===llg?' selected':'')});
    svgEl(polygon,'title',{},caption);
    if(match)polygon.onclick=()=>pick(match);
    labels.push(()=>{
      const [x,y]=label;
      const g=svgEl(svg,'g',match?{role:'button',tabindex:0,'aria-label':caption}:{});
      svgEl(g,'line',{x1:c[0],y1:c[1],x2:x,y2:y});
      svgEl(g,'circle',{cx:c[0],cy:c[1],r:4});
      svgEl(g,'rect',{x:x-78,y:y-28,width:156,height:56,rx:9});
      svgEl(g,'text',{x,y:y-5},name);
      svgEl(g,'text',{x,y:y+19,class:'number'},fmt(n));
      if(match){g.onclick=()=>pick(match);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(match);}};}
    });
  }
  for(const draw of labels)draw();
}
export function createAtlas(getSummary,getBoard){
  const district=$('mapDistrict'),llg=$('mapLLG'),zero=$('onlyZero');
  let hela;
  function choose(group){
    district.value=group.district;options();llg.value=group.llg;
    zero.checked=false;draw();$('wardGrid').scrollIntoView({block:'start'});
  }
  function options(){
    llg.replaceChildren(new Option('All LLGs',''));
    for(const d of hela.districts)if(!district.value||district.value===d.district)
      for(const l of d.llgs)llg.add(new Option(l.llg,l.llg));
  }
  function draw(){
    if(!hela)return;
    const summary=getSummary(),board=getBoard();
    const {groups,total,ready,extra}=coverage(hela,summary,board.rows);
    const all=groups.flatMap(g=>g.wards);
    $('mapTime').textContent=ready?'Province totals • last server count '+new Date(summary.at).toLocaleString():'No ward totals available yet. Connect and refresh.';
    $('mapTotal').textContent=fmt(total);
    $('mapAny').textContent=ready?all.filter(w=>w.n>0).length+' / '+all.length:'—';
    $('mapZero').textContent=ready?all.filter(w=>w.n===0).length:'—';
    zero.disabled=!ready;if(!ready)zero.checked=false;
    map(groups,choose,llg.value);
    $('mapCredit').textContent='Source: PNG NSO via UN OCHA. Simplified historical LLG outlines. Awi/Pori cannot be split reliably. The chart below includes all 18 listed LLGs. Select a map label for ward counts.';
    $('mapExceptions').textContent=extra.length?'Included in the Hela total but outside the listed ward grid: '+extra.map(r=>r.names.join(' / ')+' ('+r.count+')').join('; '):'';
    const grid=$('wardGrid');grid.replaceChildren();
    let shown=0;
    for(const g of groups){
      if((district.value&&district.value!==g.district)||(llg.value&&llg.value!==g.llg))continue;
      const wards=g.wards.filter(w=>!zero.checked||w.n===0);
      if(!wards.length)continue;
      shown+=wards.length;
      const block=document.createElement('details');grid.append(block);
      block.open=!!llg.value||zero.checked;
      const head=add(block,'summary',g.llg+' • '+g.district+'  ','llgHead');
      add(head,'span',fmt(g.n)+' registered',tone(g.n));
      add(head,'small',ready?g.wards.filter(w=>w.n===0).length+' of '+g.wards.length+' wards at zero':'Awaiting totals');
      const tiles=add(block,'div','','wardTiles');
      for(const w of wards){
        const tile=add(tiles,'div','',tone(w.n));
        add(tile,'strong',fmt(w.n));add(tile,'div',w.name);
        const a=w.assignment;
        if(!document.getElementById('summary').contains(grid))add(tile,'small',a?a.officer+' • '+a.registrations+' / '+a.target+' credited'+(a.recorded_at?' • Checked in':''):'No active assignment');
      }
    }
    if(!shown)add(grid,'p','No matching wards for this filter.');
  }
  fetch('./data/png-geolist.json').then(r=>r.json()).then(data=>{
    hela=data.provinces.find(p=>p.province==='Hela');
    for(const d of hela.districts)district.add(new Option(d.district,d.district));
    options();district.onchange=()=>{options();draw();};llg.onchange=zero.onchange=draw;
    $('resetMap').onclick=()=>{district.value='';zero.checked=false;options();draw();};
    draw();
  }).catch(()=>{$('mapTime').textContent='Area reference unavailable. Reopen Awari to retry.';});
  return draw;
}
