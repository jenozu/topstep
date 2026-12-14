'use strict';
const $=id=>document.getElementById(id);
const ctl=LF.controller({symbol:'MNQ',contract_id:'SYNTH:MNQ:2026-12',contract_name:'MNQZ26',rollover_id:'synthetic-2026-12',trading_date:'2026-12-10',source:'synthetic'});
let pending=null;
const clock=()=>Date.parse($('clock').value);
function paint(error='') {
  const v=ctl.view(); $('status').textContent=error||v.status;
  $('chart').replaceChildren(); const lines=[...v.manual,...v.owned];
  const lo=Math.min(...lines.map(x=>x.price))-10, hi=Math.max(...lines.map(x=>x.price))+10;
  for(const d of lines) {
    const el=document.createElement('div'); el.className='line';
    el.style.top=((hi-d.price)/(hi-lo)*100)+'%'; el.style.borderColor=d.color;
    el.style.borderTopStyle=d.dashed?'dashed':'solid'; el.textContent=d.label+'  '+d.price.toFixed(2);
    $('chart').append(el);
  }
  $('list').textContent=lines.map(d=>d.label+' — '+d.price.toFixed(2)).join('\n');
}
function action(fn){try{fn();paint();}catch(e){paint(e.message);}}
for(const c of LF.categories){const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.value=c;i.checked=true;l.append(i,document.createTextNode(c));$('categories').append(l);i.onchange=()=>action(()=>ctl.categories([...$('categories').querySelectorAll('input:checked')].map(x=>x.value)));}
$('enable').onchange=()=>action(()=>ctl.enable($('enable').checked));
$('clock').onchange=()=>action(()=>ctl.expire(clock()));
$('file').onchange=async()=>{pending=null;try{const f=$('file').files[0];if(!f||f.size>200000)throw Error('Invalid file size');pending=JSON.parse(await f.text());paint('Loaded — explicitly apply');}catch(e){try{ctl.apply(null,clock());}catch(_){}paint('Import rejected: '+e.message);}};
$('apply').onclick=()=>action(()=>ctl.apply(pending,clock()));
$('refresh').onclick=()=>action(()=>ctl.refresh(clock()));
$('clear').onclick=()=>action(()=>ctl.clear());
paint();
