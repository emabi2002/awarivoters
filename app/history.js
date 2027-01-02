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
 const party=$('histParty'),p=$('histProvince'),d=$('histDistrict'),l=$('histLlg'),kind=$('histKind'),output=$('histResults'),live=$('histCurrent'),find=$('histSearch'),msg=$('histNotice');
 let seats=[],areas=[],counts=null,stamp,seq=0;
 async function pages(params){
  const out=[];
  for(let offset=0;offset<5000;){
   const part=await get({...params,limit:500,offset});
   if(!part.length)return out;
   out.push(...part);offset+=part.length;
  }
  throw Error('Too many returns.');
 }
 const get=async params=>(await client().request('/rest/v1/awari_results_2022?'+new URLSearchParams(params))).json();
const localCache=new Map();
 const candidate=$('mapCandidate');
 async function localRows(province,open,district){
  const key=JSON.stringify([province,open,open?district:'']);
  if(!localCache.has(key)){
   const params={select:'seat,district,llg,candidates,source_path,status,formal',province:'eq.'+province,source_path:'not.like.anu/*',seat:open?'like.* Open':'not.like.* Open',order:'source_path.asc'};
   if(open&&district)params.district='eq.'+district;
   localCache.set(key,pages(params).catch(e=>{localCache.delete(key);throw e}));
  }
  return localCache.get(key);
 }
 $('mapBack').onclick=()=>{p.value=d.value=l.value=candidate.value=find.value='';update()};
 $('districtBack').onclick=()=>{d.value=l.value='';update()};
 candidate.onchange=()=>{find.value='';draw()};
  async function load(){
  localCache.clear();
  const id=++seq;msg.textContent='Loading 2022 results…';output.replaceChildren();live.replaceChildren();
  try{
   const [s,a,c]=await Promise.all([pages({select:'*',source_path:'like.anu/*',order:'seat.asc'}),pages({select:'province,seat,district,llg,source_path,status',source_path:'not.like.anu/*',order:'source_path.asc'}).catch(()=>[]),client().request('/rest/v1/rpc/awari_dashboard_totals',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).catch(()=>null)]);
   if(id!==seq)return;
   if(!s.length)throw Error('No seat returns received.');
   options(party,s.flatMap(r=>r.candidates.map(v=>v[1])).filter(n=>n&&!['nd','.'].includes(n)),'All candidates');
   for(const opt of party.options)if(opt.value)opt.textContent=partyLabel(opt.value);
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
const isLocal=!!p.value;
  $('localControls').hidden=!isLocal;$('partyField').hidden=$('nationalNote').hidden=isLocal;
  $('districtBack').hidden=!d.value;
  $('listTitle').textContent=isLocal?(d.value?'LLG figures':'District figures'):'All 22 provinces · votes and percentages';
  $('scoreList').open=isLocal;
  $('localCredit').textContent='';
  const svg=$('provincePlot');svg.parentElement.hidden=false;svg.replaceChildren();$('provinceList').replaceChildren();
  let selectedName='';
  if(isLocal){
   $('mapStats').textContent='Loading '+p.value+'…';$('mapKey').textContent='';
   const prov=p.value,dist=d.value;
   try{
    const [results,geo]=await Promise.all([localRows(prov,open,dist),getBoundaries(prov)]);
    if(id!==seq)return;
    const canPick=!open||!!dist;
    const names=results.filter(r=>!r.llg&&(!r.district||open)).flatMap(r=>r.candidates.map(c=>c[0]));
    options(candidate,canPick?names:[],canPick?'All candidates':'Choose an Open district first');
    candidate.disabled=!canPick||!names.length;
    selectedName=candidate.value;
    localMap(prov,dist,l.value,geo,results,selectedName,area=>{
     if(dist)l.value=area;
     else{d.value=area;l.value=''}
     find.value='';update();
    });
   }catch(e){if(id!==seq)return;$('mapStats').textContent='Map unavailable. Refresh history when connected.'}
  }else{
   svg.removeAttribute('data-local');svg.setAttribute('viewBox','25 135 1130 780');svg.setAttribute('aria-label','PNG province map');
   plot(seats,open,party.value,p.value,name=>{p.value=name;d.value=l.value=find.value=candidate.value='';update()});
  }

  if(!areas.length&&d.value&&!open){msg.textContent='Local reports unavailable. Refresh history.';return}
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
   const items=all.filter(v=>(!selectedName||norm(v[0])===norm(selectedName))&&(!q||[v[0],v[1],partyLabel(v[1])].join(' ').toLowerCase().includes(q)));
   if((q||selectedName)&&!items.length)continue;
   shown++;total+=items.length;
   const card=el('details');card.open=pool.length===1||!!q||!!p.value;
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
  msg.textContent=shown?shown+(shown===1?' return · ':' returns · ')+total+(total===1?' candidate entry · ':' candidate entries · ')+(local?'PNGEC preliminary figures':'ANU research dataset'):'No exact candidate match in this return. Clear the selection to see all names.';
 }
 p.onchange=()=>{candidate.value=find.value=d.value=l.value='';update()};d.onchange=()=>{if(kind.value==='open')candidate.value='';l.value='';update()};kind.onchange=()=>{candidate.value=find.value='';draw()};l.onchange=draw;
 find.onchange=draw;$('histGo').onclick=draw;$('histReload').onclick=load;
 party.onchange=draw;
 return ()=>seats.length?draw():load();
}

// Simplified PNG National Statistics Office / OCHA ROAP via geoBoundaries gbOpen ADM1, CC BY 3.0 IGO.
const shapes=[["Bougainville",1065,499,"M1027,457 1025,454 1026,461 1027,457ZM1031,450 1027,451 1032,455 1034,459 1032,461 1030,459 1029,472 1032,479 1032,485 1047,497 1048,504 1064,511 1067,520 1064,527 1061,526 1067,534 1074,541 1091,550 1100,551 1107,544 1111,545 1114,540 1114,543 1113,544 1114,546 1118,540 1115,526 1107,515 1094,505 1094,501 1094,505 1091,505 1087,501 1083,501 1078,489 1063,480 1062,471 1054,460 1055,458 1042,458 1031,450ZM1030,433 1023,420 1016,429 1019,427 1019,427 1020,428 1019,439 1023,452 1028,446 1030,433ZM996,383 992,382 995,384 996,390 994,389 993,387 992,386 991,386 994,390 996,390 997,387 996,383Z"],["Central",515,705,"M465,614 459,617 454,624 447,624 447,671 456,678 460,687 463,685 459,692 464,702 482,708 487,706 486,701 491,704 485,708 487,709 485,709 483,708 483,709 485,717 483,719 490,720 492,731 493,729 497,734 495,729 501,725 510,728 512,739 524,752 526,761 533,769 539,771 541,777 545,774 550,777 550,774 552,773 553,777 550,777 556,777 560,781 568,779 576,771 572,777 583,780 588,785 599,782 605,784 609,780 608,779 609,780 608,778 609,778 611,779 610,780 612,782 613,781 613,780 615,779 616,780 613,781 615,781 615,783 610,784 613,784 614,784 611,784 613,785 612,787 624,787 628,790 637,786 653,792 656,789 656,789 662,793 660,795 677,794 677,772 668,772 662,770 662,767 651,766 654,759 648,759 640,753 634,756 628,752 627,758 629,764 619,765 617,768 615,766 601,762 588,751 585,753 579,753 575,746 563,740 561,736 564,730 559,721 553,721 548,711 542,712 539,703 535,698 529,697 529,693 522,685 524,682 521,681 536,668 522,654 517,656 486,627 479,630 475,625 472,627 472,618 465,614Z"],["Chimbu",345,514,"M356,475 341,477 337,475 335,479 337,486 328,493 333,497 331,498 331,508 325,511 322,518 319,516 319,520 311,522 309,528 318,530 321,537 340,543 345,540 350,546 362,549 363,546 371,551 375,541 372,538 364,538 357,530 349,527 350,519 363,519 369,511 368,499 363,499 359,496 358,490 362,481 356,475Z"],["East New Britain",814,427,"M755,495 755,491 758,493 763,491 771,492 775,488 783,487 785,483 796,477 799,469 806,467 806,464 802,464 803,456 810,457 814,460 817,454 827,461 846,451 849,443 836,430 837,419 855,418 862,410 867,398 863,385 868,374 852,371 851,364 856,367 852,359 849,364 839,364 842,368 836,374 829,370 828,365 807,363 804,365 807,377 814,384 813,390 816,393 816,404 818,406 815,415 819,419 800,419 793,424 779,449 786,452 772,464 766,461 765,470 755,473 743,471 742,484 755,495ZM871,358 869,361 873,365 875,361 871,358Z"],["East Sepik",212,361,"M249,307 250,311 255,309 251,307 249,307ZM320,350 317,337 307,335 300,335 303,338 305,336 306,336 306,338 310,336 310,336 309,338 306,338 307,342 307,342 305,342 306,338 302,338 300,336 297,337 298,341 294,337 293,339 288,336 287,338 286,338 286,337 292,335 281,337 275,330 259,322 259,318 258,321 252,318 246,311 217,305 216,318 214,316 213,319 198,313 193,308 189,312 184,311 182,327 184,344 177,344 177,355 127,355 127,353 122,352 123,349 120,350 94,368 94,393 163,393 163,417 168,420 171,417 179,420 187,419 191,423 200,422 211,429 225,428 231,431 283,419 320,391 320,350ZM248,302 246,305 253,306 252,304 248,302ZM288,295 286,293 284,295 286,298 288,295Z"],["Eastern Highlands",388,523,"M409,490 397,488 396,484 390,483 387,488 381,488 377,479 370,483 369,479 362,481 358,490 359,496 363,499 368,499 369,511 363,519 350,519 349,527 357,530 364,538 372,538 375,541 371,551 400,570 405,566 414,568 414,560 421,553 419,541 422,539 430,504 415,496 409,490Z"],["Enga",236,456,"M297,435 291,433 287,425 278,421 231,431 225,428 211,429 194,422 193,461 228,473 234,481 246,488 260,483 268,486 266,477 270,478 273,475 277,476 283,473 282,461 279,459 280,453 290,444 297,444 297,435Z"],["Gulf",397,605,"M425,587 363,546 362,549 350,546 345,540 340,543 333,539 277,547 210,547 210,561 275,629 262,601 261,599 262,598 259,597 254,592 254,590 258,590 258,586 255,586 251,579 246,580 250,578 254,581 255,585 258,585 259,586 259,590 255,592 259,596 263,597 268,606 286,614 281,609 282,607 280,606 281,604 279,604 279,604 279,602 277,603 273,603 271,601 271,600 271,600 270,599 270,598 269,598 268,598 268,596 268,596 268,596 268,595 273,602 279,602 279,602 279,603 281,604 280,606 282,607 283,610 290,616 292,614 291,613 291,612 290,612 289,612 288,611 291,612 292,613 292,612 288,606 288,602 287,600 286,599 285,600 282,601 282,598 280,598 279,596 280,594 281,593 280,593 278,593 278,592 281,593 279,596 282,598 283,600 286,599 287,599 291,604 291,603 292,602 293,602 291,598 295,604 294,601 297,601 295,598 298,593 297,593 296,592 297,591 296,591 295,591 297,591 297,593 298,591 297,589 297,586 296,585 294,584 292,582 293,580 291,577 291,574 293,579 294,578 295,578 295,576 296,575 299,573 300,573 297,575 295,578 293,578 295,584 312,583 313,584 314,586 312,587 315,587 318,591 317,587 317,585 317,588 319,587 319,589 320,584 323,589 324,584 325,585 325,585 324,589 325,588 326,588 326,590 325,591 326,591 328,591 327,590 327,588 329,591 328,593 332,588 331,586 332,584 332,584 332,584 331,585 331,585 331,585 330,582 331,580 331,585 332,583 334,581 335,582 336,579 338,578 336,582 332,583 333,585 332,587 333,588 334,585 335,586 332,589 333,592 333,593 332,593 333,594 333,596 330,597 333,600 333,598 334,594 340,594 339,591 340,590 341,590 341,590 341,586 341,586 343,586 343,585 342,585 341,584 342,584 344,584 344,583 346,583 344,584 342,584 343,585 343,586 340,594 337,597 339,601 341,600 340,600 339,599 339,599 339,598 343,602 345,601 347,601 343,602 340,602 340,604 343,603 339,605 341,606 342,605 343,605 341,606 339,606 340,611 343,607 341,611 343,609 346,609 345,613 347,611 349,617 351,616 349,613 350,611 352,617 354,618 357,616 356,617 356,616 354,614 354,613 354,613 357,615 357,617 362,620 361,614 362,614 364,614 361,615 363,616 363,616 365,617 366,620 374,621 377,623 378,626 380,625 379,624 378,623 378,623 380,621 378,623 381,624 380,626 379,627 400,627 403,626 400,626 402,625 407,623 404,626 406,627 406,629 407,629 406,629 405,627 403,627 408,632 425,636 429,641 427,640 428,643 436,647 440,651 437,650 439,659 447,671 447,624 454,624 459,617 465,614 449,602 429,599 425,587ZM295,612 293,616 299,615 297,613 295,612ZM280,618 276,613 270,610 273,616 280,618ZM345,609 341,612 347,616 344,613 345,609ZM310,608 309,610 316,616 313,612 310,608ZM303,610 301,605 300,605 301,610 303,610ZM294,607 292,603 291,604 289,603 290,607 296,612 298,608 294,607ZM308,610 308,602 305,603 307,606 305,610 308,613 310,612 308,610ZM298,602 297,606 299,606 300,604 298,602ZM294,606 298,606 297,605 297,601 294,606ZM304,602 300,601 302,602 305,608 306,606 304,604 304,602ZM322,600 317,598 320,604 322,600ZM332,604 333,601 329,597 328,601 332,604ZM326,597 323,598 323,601 320,605 326,605 326,601 324,602 324,601 326,601 326,597ZM313,599 311,597 311,596 311,596 311,601 318,608 314,602 314,599 313,599ZM336,595 333,598 335,598 332,606 335,605 336,608 338,605 337,604 336,602 338,604 339,602 336,599 336,595ZM316,595 311,596 312,596 312,597 313,598 313,599 315,598 313,597 313,597 313,597 314,596 315,596 313,597 315,598 315,603 316,595ZM302,597 299,595 298,593 300,600 302,597ZM307,592 305,593 307,595 307,598 310,598 307,592ZM327,597 324,592 323,592 323,593 323,594 323,597 327,597ZM310,593 308,593 310,597 312,595 310,594 311,592 310,593ZM305,595 301,592 302,593 302,596 302,600 305,601 305,604 307,602 303,599 303,599 303,599 304,599 303,598 304,598 303,597 304,598 304,599 303,599 303,600 307,602 307,600 306,599 305,595ZM302,596 302,593 298,592 299,594 302,596ZM332,592 329,593 330,597 330,594 332,593 331,593 331,593 331,592 332,592ZM321,595 319,592 320,593 318,597 321,595ZM310,589 308,589 309,590 309,591 308,592 310,593 312,589 310,589ZM324,592 325,588 324,589 323,589 322,588 322,589 322,590 322,590 324,592ZM300,588 298,587 299,591 303,591 304,592 302,589 300,590 301,589 300,588ZM308,584 298,586 303,590 305,589 307,589 308,587 309,587 308,586 308,584ZM313,584 309,584 309,586 309,588 312,589 314,595 315,593 316,592 317,596 319,593 315,587 312,588 313,584Z"],["Hela",186,467,"M193,423 187,419 179,420 171,417 169,420 163,417 163,427 160,427 163,433 162,443 152,443 145,453 184,484 184,502 203,508 217,516 214,511 222,511 222,501 237,502 237,497 240,497 238,495 237,483 228,473 193,461 193,423Z"],["Jiwaka",320,478,"M352,475 349,466 344,465 334,458 333,454 320,446 318,442 300,436 307,443 301,456 312,456 313,467 316,468 315,473 306,473 307,477 300,481 302,491 307,492 314,488 314,502 306,507 322,518 332,506 331,499 333,497 328,494 337,486 335,479 337,475 341,477 352,475Z"],["Madang",343,418,"M474,479 464,473 452,463 447,463 444,460 440,462 419,453 403,454 401,449 404,438 407,435 406,436 405,431 407,427 404,425 407,425 405,416 406,409 397,403 388,391 372,377 363,378 352,374 344,364 339,363 340,358 334,356 331,353 326,352 326,351 320,350 320,391 278,421 287,425 293,434 318,442 320,446 333,454 334,458 344,465 349,466 352,475 356,475 362,481 369,479 370,483 377,479 381,488 387,488 390,483 396,484 397,488 409,490 455,490 474,479ZM497,435 490,438 490,445 500,451 505,448 505,445 503,439 497,435ZM438,407 437,403 434,405 435,408 438,407ZM423,390 419,387 414,390 412,401 416,403 423,400 423,390ZM353,352 349,355 352,359 356,355 353,352Z"],["Manus",486,217,"M514,236 512,238 511,241 517,237 514,236ZM547,227 544,232 541,232 539,236 550,233 552,230 547,227ZM521,212 516,208 518,211 518,213 519,212 519,214 515,213 514,214 512,215 520,215 521,212ZM480,207 469,210 465,208 462,212 460,209 463,218 458,219 457,218 455,224 459,228 462,223 469,224 467,219 469,219 481,224 494,224 498,222 504,224 508,220 509,218 508,217 509,215 514,213 512,213 501,209 500,210 497,208 480,207Z"],["Milne Bay",697,781,"M677,794 690,798 694,805 696,801 695,801 694,801 697,799 702,803 709,799 708,803 706,804 704,803 703,806 702,805 698,807 692,805 691,807 693,807 690,809 693,808 697,811 698,808 697,812 701,810 703,812 702,813 701,813 701,814 702,813 703,815 704,813 706,816 707,815 708,817 713,815 714,819 723,815 730,818 733,813 739,814 742,811 749,809 746,803 724,798 724,793 729,791 744,795 745,793 750,792 752,791 753,791 761,786 743,790 740,787 741,785 736,786 721,783 713,776 709,778 690,771 680,757 704,751 701,744 692,745 684,743 682,742 662,744 661,742 628,750 631,756 640,753 648,759 654,759 651,766 662,767 662,770 668,772 677,772 677,794ZM925,863 922,864 923,868 931,873 929,875 935,874 935,879 943,878 942,881 949,882 947,884 949,886 951,883 964,883 958,876 925,863ZM994,860 989,863 990,861 984,861 989,864 981,864 978,866 985,870 988,867 990,869 990,867 998,869 999,864 994,860ZM918,853 915,854 917,855 917,856 918,856 922,858 923,861 927,858 918,853ZM913,851 908,853 911,855 913,851ZM867,817 864,819 869,821 869,818 867,817ZM896,813 888,816 876,814 892,820 902,817 896,813ZM775,812 764,812 763,816 769,814 773,817 775,812ZM750,813 748,813 753,814 752,812 750,813ZM761,808 759,810 755,808 760,813 761,815 756,814 754,812 753,814 763,816 761,808ZM773,789 770,789 770,790 771,792 773,789ZM753,750 753,756 759,759 762,769 766,770 766,767 769,770 768,772 766,771 767,778 780,779 785,783 790,769 789,764 783,766 780,772 777,773 772,769 774,766 753,750ZM770,741 767,743 770,744 772,747 772,742 770,741ZM734,723 730,726 730,729 737,738 731,742 731,744 739,744 755,748 756,746 759,746 759,751 765,748 760,741 762,736 756,729 746,730 734,723ZM716,714 709,718 707,726 724,737 726,733 723,732 727,727 723,719 716,714ZM891,702 876,699 873,703 877,702 885,708 889,706 887,710 890,712 885,713 891,718 891,712 897,718 906,716 907,718 908,716 903,714 912,711 904,705 899,705 896,700 891,702ZM872,696 867,699 870,706 870,698 876,700 872,696ZM783,690 779,686 782,690 781,691 779,690 778,691 783,691 783,690ZM764,671 768,665 767,664 764,671ZM779,658 772,661 770,667 777,668 779,671 773,681 779,686 777,683 781,670 778,665 779,658Z"],["Morobe",453,556,"M557,630 550,626 540,626 537,615 532,613 535,617 532,617 531,611 525,609 526,605 520,602 523,601 519,600 519,599 517,600 515,595 509,595 510,593 509,592 506,595 506,592 503,592 504,590 500,586 499,576 494,570 495,561 493,564 486,558 488,542 485,540 488,542 501,539 504,542 530,542 531,540 542,540 550,535 550,532 547,531 550,530 550,520 547,513 540,509 530,494 514,484 509,484 505,488 495,487 494,484 490,486 481,479 474,479 455,490 409,490 415,496 430,504 422,539 419,541 421,553 414,560 414,568 405,566 400,570 425,587 426,597 449,602 472,618 472,627 475,625 479,630 484,627 490,630 502,630 504,633 508,630 557,630ZM545,452 543,455 544,464 551,472 558,475 561,478 566,464 559,458 545,452ZM566,451 568,449 565,446 564,450 566,451ZM532,440 529,442 532,444 534,442 532,440Z"],["National Capital",505,732,"M510,735 510,728 504,725 495,730 498,733 496,730 499,729 500,734 507,738 507,734 510,735Z"],["New Ireland",715,245,"M956,357 955,351 950,356 954,359 956,357ZM962,352 959,350 956,351 962,352ZM927,315 925,310 922,312 927,315ZM934,307 927,307 933,309 934,307ZM884,282 876,286 884,296 886,290 884,282ZM762,273 754,277 752,279 757,277 770,278 767,277 762,273ZM838,268 836,272 843,280 845,275 838,268ZM744,260 746,262 750,262 747,260 744,260ZM835,259 833,266 836,269 838,268 840,268 840,263 835,259ZM743,258 737,258 741,261 743,258ZM839,252 837,253 836,256 841,256 839,252ZM781,264 756,249 754,253 761,255 761,256 759,257 762,257 761,259 749,261 757,265 763,263 777,269 780,273 800,284 803,288 814,293 820,301 833,310 850,314 864,325 865,330 875,340 888,362 885,382 887,389 891,397 894,398 895,401 900,404 901,409 914,392 912,383 918,376 917,367 912,363 905,348 899,348 897,340 892,342 879,337 874,325 869,327 865,317 854,312 843,297 826,293 817,283 804,278 799,273 785,271 781,264ZM714,235 696,244 704,247 712,258 714,256 726,256 724,258 731,256 731,253 732,248 731,249 731,243 719,239 714,235ZM702,187 697,184 697,186 693,186 695,188 696,187 700,188 702,187ZM678,167 668,162 666,171 668,172 674,176 676,175 678,178 682,177 678,167Z"],["Northern",566,699,"M557,630 508,630 504,633 502,630 490,630 517,656 522,654 536,668 521,681 524,682 522,685 529,693 529,697 535,698 539,703 542,712 548,711 553,721 559,721 564,730 561,736 563,740 575,746 579,753 585,753 588,751 601,762 615,766 617,768 619,765 629,764 626,755 629,749 632,748 633,750 661,742 655,736 653,737 647,735 643,728 648,712 653,710 649,708 653,707 650,707 653,706 650,706 651,702 647,703 647,700 639,702 640,699 636,702 636,704 634,703 630,705 623,703 623,705 622,705 623,706 623,706 623,708 622,708 623,709 623,710 622,710 622,707 623,706 622,706 620,708 619,706 613,709 603,706 595,697 597,694 594,693 591,678 576,669 575,664 577,662 569,635 559,635 557,630Z"],["Southern Highlands",265,513,"M272,487 260,483 246,488 237,483 238,495 240,497 237,497 237,502 222,501 222,511 214,511 217,516 203,508 184,502 184,547 277,547 330,540 319,535 318,530 310,530 311,522 319,520 319,516 280,490 272,493 272,487Z"],["West New Britain",674,463,"M815,415 811,418 807,415 803,417 794,414 794,417 788,419 776,430 767,451 761,455 753,452 748,458 742,458 740,454 732,450 720,459 706,456 706,448 701,440 705,438 705,430 713,424 707,420 701,423 702,434 693,443 698,449 692,456 685,454 684,456 681,459 677,458 678,453 676,452 677,455 670,455 664,459 658,458 645,461 629,452 616,457 606,454 599,458 590,451 584,454 582,466 587,474 612,481 612,486 617,484 621,487 619,490 621,488 630,493 632,491 630,495 633,495 634,497 633,497 634,498 633,498 634,499 634,500 633,500 632,499 633,501 637,501 640,495 646,497 653,494 663,497 672,510 686,509 690,510 690,508 692,509 693,511 694,509 697,508 700,509 700,512 703,510 701,509 703,507 706,510 711,507 713,506 716,510 723,508 728,509 742,498 743,501 749,498 752,499 755,495 742,484 743,471 755,473 765,470 766,461 772,464 786,452 779,449 793,424 800,419 819,419 815,415ZM786,414 780,412 778,415 785,416 786,414ZM641,411 638,412 639,414 642,413 641,411ZM665,395 661,396 661,399 664,399 665,396 668,400 668,396 665,395Z"],["West Sepik",150,350,"M216,305 178,297 164,289 155,288 146,282 149,284 146,285 146,281 140,278 131,278 128,274 94,260 92,257 70,252 70,420 149,446 153,442 161,443 163,393 94,393 94,368 123,349 122,352 127,353 127,355 177,355 177,344 184,344 182,327 184,311 189,312 193,308 198,313 213,319 214,316 216,318 216,305Z"],["Western Highlands",299,470,"M307,443 297,436 296,445 290,444 280,453 279,459 282,461 283,473 277,476 273,475 271,478 266,477 265,479 268,486 272,487 272,493 280,490 306,507 314,502 314,488 307,492 302,491 300,481 307,477 306,473 315,473 316,468 313,467 312,456 301,456 307,443Z"],["Western",153,588,"M184,547 184,484 145,453 149,446 70,420 70,512 67,513 67,520 64,519 67,524 64,525 65,529 59,533 61,533 59,540 63,543 61,545 64,547 63,549 67,550 67,554 71,553 71,709 79,716 87,714 94,709 114,715 143,712 142,698 144,712 152,711 155,708 156,700 157,698 155,696 153,694 147,694 147,693 154,694 158,698 155,710 172,716 180,722 189,721 191,717 195,718 211,707 227,700 223,702 237,700 239,697 238,682 217,661 205,659 193,652 186,651 172,656 165,643 157,643 153,646 148,647 147,646 146,645 142,643 139,640 150,646 157,641 165,641 168,643 170,651 175,653 187,649 200,653 203,652 201,650 208,654 234,647 253,646 253,642 243,636 237,629 236,625 234,630 234,619 232,622 230,623 231,624 232,627 229,628 229,627 229,626 229,626 227,628 227,628 229,626 232,627 228,622 228,616 228,621 234,618 236,623 241,624 244,630 253,629 261,633 271,633 269,627 267,628 264,626 264,622 265,625 270,627 274,630 210,561 210,547 184,547ZM229,707 227,707 224,709 228,710 229,707ZM238,702 241,698 236,701 238,702ZM240,679 241,684 241,685 242,681 240,679ZM231,670 233,668 228,666 231,670ZM257,666 253,663 253,667 257,666ZM263,661 260,662 264,665 265,663 263,661ZM252,659 247,661 241,660 250,665 246,663 251,664 252,659ZM243,666 223,659 254,680 255,675 243,666ZM211,659 215,657 208,657 211,659ZM250,656 232,656 247,661 250,656ZM255,654 247,654 254,659 257,657 255,654ZM230,653 221,653 219,654 228,655 230,653ZM260,643 253,642 253,646 259,646 260,643ZM256,637 251,637 255,642 259,640 256,637ZM259,637 253,631 248,632 250,636 259,637ZM243,631 240,625 237,625 243,635 250,638 248,635 247,633 243,631Z"]];
const codes=['ARB','CEN','SIM','ENB','ESP','EHP','ENG','GUL','HEL','JWK','MAD','MAN','MBP','MOR','NCD','NIP','ORO','SHP','WNB','WSP','WHP','WES'];
const labels={HEL:[157,463],ENG:[217,421],WHP:[260,373],JWK:[369,368],SIM:[350,570],EHP:[432,494],SHP:[241,541],MAD:[402,324],NCD:[418,774],CEN:[493,664],ORO:[602,659]};
const colours=['#dfe9ee','#b3e5dc','#63c2b1','#16877e','#075568'];
const partyLabel=x=>x==='Papua and Niugini Union Pati'?'PANGU · '+x:x==='People’s National Congress Party'?'PNC · '+x:x==='Independent'?'Independents combined':x;
export function provinceScores(seats,open,party){
 return shapes.map(([name,x,y,path],i)=>{
  const rows=seats.filter(r=>r.province===name&&r.seat.endsWith(' Open')===open);
  const valid=rows.filter(r=>r.status==='ok'&&r.formal>0);
  const total=valid.reduce((n,r)=>n+r.formal,0);
  const list=valid.flatMap(r=>r.candidates);
  const picked=party?list.filter(c=>c[1]===party):list;
  const votes=picked.reduce((n,c)=>n+c[2],0);
  return {name,x,y,path,code:codes[i],total,votes,ratio:total?votes/total:null,seats:rows.length,complete:valid.length,entries:picked.length};
 });
}
function plot(seats,open,party,selected,choose){
 const data=provinceScores(seats,open,party),max=Math.max(1,...data.map(r=>r.total));
 const chart=$('provincePlot'),list=$('provinceList');
 chart.replaceChildren();list.replaceChildren();
 const svg=(tag,attrs,txt)=>{
  const obj=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))obj.setAttribute(k,v);
  if(txt)obj.textContent=txt;return obj;
 };
 const figures=r=>!r.total?'Unavailable':(party?fmt(r.votes)+' / '+fmt(r.total)+' · '+share(r.votes,r.total):fmt(r.total)+' votes')+(r.complete<r.seats?' (partial)':'');
 const paint=r=>!r.total?'#b7bdc7':colours[party?(r.ratio===0?0:r.ratio<.1?1:r.ratio<.25?2:r.ratio<.5?3:4):Math.ceil(4*r.total/max)];
 const focus=data.filter(r=>!selected||r.name===selected);
 const sum=k=>focus.reduce((n,r)=>n+r[k],0);
 $('mapStats').textContent=(selected||'Papua New Guinea')+' · '+(party?partyLabel(party):'All candidates')+' · '+(sum('total')?fmt(sum('votes'))+' first preferences'+(party?' of '+fmt(sum('total'))+' ('+share(sum('votes'),sum('total'))+')':''):'Votes unavailable')+' · '+sum('complete')+' of '+sum('seats')+' seats included';
 $('mapKey').textContent=(party?'Party share · 0%, below 10%, 10–24.99%, 25–49.99%, 50%+':'First preferences · darker shades indicate higher totals')+'. Grey indicates unavailable data. Only complete seats count. Click a province to see candidates.';
 for(const r of data){
  const path=svg('path',{d:r.path,fill:paint(r),stroke:r.name===selected?'#db7300':'white','stroke-width':r.name===selected?5:1.5});
  path.append(svg('title',{},r.name+' · '+figures(r)));path.onclick=()=>choose(r.name);chart.append(path);
 }
 for(const r of data){
  const [x,y]=labels[r.code]||[r.x,r.y];
  const group=svg('g',{});group.onclick=()=>choose(r.name);
  if(labels[r.code])group.append(svg('line',{x1:r.x,y1:r.y,x2:x,y2:y,stroke:'#274253','stroke-width':2}));
  group.append(svg('rect',{x:x-27,y:y-14,width:54,height:28,rx:6,fill:r.name===selected?'#ffcb66':'white'}),svg('text',{x,y:y+7,'text-anchor':'middle',fill:'#103047','font-size':20,'font-weight':700},r.code));
  group.append(svg('title',{},r.name+' · '+figures(r)));chart.append(group);
 }
 for(const r of data){
  const b=el('button');b.type='button';b.setAttribute('aria-pressed',String(selected===r.name));
  const icon=svg('svg',{width:14,height:14});icon.append(svg('rect',{width:14,height:14,fill:paint(r)}));
  b.append(icon,el('span',r.code+' · '+r.name),el('strong',figures(r)));b.onclick=()=>choose(r.name);list.append(b);
 }
}
const outlinesByProvince=new Map();
function getBoundaries(prov){
 if(!outlinesByProvince.has(prov)){
  const id=shapes.findIndex(row=>row[0]===prov);
  outlinesByProvince.set(prov,fetch('./data/areas-'+id+'.json').then(r=>r.json()).catch(e=>{outlinesByProvince.delete(prov);throw e}));
 }
 return outlinesByProvince.get(prov);
}
export function localScore(row,name){
 if(!row||row.status!=='ok'||!row.formal)return null;
 if(!name)return row.formal;
 const matched=row.candidates.filter(c=>norm(c[0])===norm(name));
 return matched.length===1&&Number.isInteger(matched[0][2])?matched[0][2]:null;
}
function localMap(province,district,llg,geo,results,name,choose){
 const chart=$('provincePlot'),list=$('provinceList');
 const rows=results.filter(r=>district?r.district===district&&!!r.llg:!!r.district&&!r.llg);
 const key=r=>district?r.llg:r.district;
 const data=rows.map(r=>({area:key(r),votes:localScore(r,name),formal:r.formal})).sort((a,b)=>a.area.localeCompare(b.area));
 const parts=district?geo.llgs.filter(g=>g[0]===district):geo.districts;
 const max=Math.max(1,...data.map(r=>r.votes||0));
 const colour=r=>!r||r.votes==null?'#bdc9cf':colours[Math.ceil(4*r.votes/(name?r.formal:max))];
 const number=r=>!r||r.votes==null?'Unavailable':fmt(r.votes)+(name?' · '+share(r.votes,r.formal):' votes');
 const title=[province,district,llg].filter(Boolean).join(' / ');
 const overall=results.find(r=>r.district===district&&r.llg===llg);
 const stats=overall?number({votes:localScore(overall,name),formal:overall.formal}):'';
 $('mapStats').textContent=[title,name||'All first preferences',stats,'PNGEC preliminary'].filter(Boolean).join(' · ');
 $('mapKey').textContent=(name?'Darker shading means a higher first-preference share.':'Darker shading means more first preferences.')+' Grey means unavailable. Select a numbered area or use the list. PNGEC preliminary counts can differ from the ANU seat figures.';
 chart.setAttribute('aria-label',title+' 2022 results');chart.setAttribute('data-local','');
 const draw=(tag,attrs,label)=>{
  const obj=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))obj.setAttribute(k,v);
  if(label)obj.textContent=label;
  return obj;
 };
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const part of parts)for(const match of part[4].matchAll(/(\d+),(\d+)/g)){
  const x=+match[1],y=+match[2];left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
 }
 const size=Math.max(right-left,bottom-top)/47;
 const labels=[];
 if(parts.length){
  chart.setAttribute('viewBox',[left-size*2,top-size*2,right-left+size*4,bottom-top+size*4].join(' '));
  for(const [d,l,x,y,path] of parts){
   const area=district?l:d;
   const i=data.findIndex(r=>r.area===area),row=data[i];
   const poly=draw('path',{d:path,fill:colour(row),'fill-rule':'evenodd',stroke:llg&&llg===area?'#e15d00':'white','stroke-width':llg&&llg===area?3:1.2,'vector-effect':'non-scaling-stroke'});
   poly.append(draw('title',{},area+' · '+number(row)));chart.append(poly);
   if(!row)continue;
   poly.onclick=()=>choose(area);
   const g=draw('g',{});g.onclick=poly.onclick;
   g.append(draw('circle',{cx:x,cy:y,r:size*1.22,fill:llg===area?'#ffcd75':'#fff',stroke:'#426578','stroke-width':size*.06}),draw('text',{x,y:y+size*.49,'font-size':size*1.52,'font-weight':700,'text-anchor':'middle',fill:'#11364b'},String(i+1)));
   labels.push(g);
  }
  chart.append(...labels);
 }
 chart.parentElement.hidden=!parts.length;
 const missing=[];
 data.forEach((r,i)=>{
  const b=el('button');b.type='button';b.setAttribute('aria-pressed',String(llg===r.area));
  const mapped=parts.some(g=>(district?g[1]:g[0])===r.area);
  if(!mapped)missing.push(r.area);
  b.append(el('span',(i+1)+'. '+r.area+(mapped?'':' · list only')),el('strong',number(r)));
  b.onclick=()=>choose(r.area);list.append(b);
 });
 $('localCredit').textContent=(missing.length?missing.length+' areas have no matched boundary. ':'')+'Indicative boundaries only. '+(district?'LLGs from PNG NSO / OCHA.':'Districts from ANU CartoGIS, 2022.');
}
