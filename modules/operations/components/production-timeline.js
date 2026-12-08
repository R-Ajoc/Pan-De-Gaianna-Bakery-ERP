export function renderProductionTimeline(container, progress) {
  const names={done:'Done',current:'Current',blocked:'On hold',pending:'Pending',historical:'Historical','not-required':'Not applicable'};
  container.replaceChildren(...progress.steps.map((step,index)=>{
    const item=document.createElement('li');item.className=`batch-step is-${step.state}`;
    if(['current','blocked'].includes(step.state))item.setAttribute('aria-current','step');
    const number=document.createElement('span');number.className='batch-step-number';number.textContent=String(index+1);number.setAttribute('aria-hidden','true');
    const title=document.createElement('strong');title.textContent=step.label;
    const state=document.createElement('span');state.className='batch-step-state';state.textContent=names[step.state];
    item.append(number,title,state);
    if(step.at && Number.isFinite(Date.parse(step.at))) {
      const time=document.createElement('time');time.dateTime=step.at;
      time.textContent=new Date(step.at).toLocaleString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});item.append(time);
    } else if(step.state==='done' && step.id!=='ready') {
      const missing=document.createElement('small');missing.textContent='Time not recorded';item.append(missing);
    }
    if(step.detail && ['blocked','historical'].includes(step.state)){const detail=document.createElement('small');detail.textContent=step.detail;item.append(detail);}
    return item;
  }));
}
