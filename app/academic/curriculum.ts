export function unitPlan(title: string) {
  const start = /(?:^|\s)([12])$/.exec(title.trim())?.[1];
  if (!start) return null;
  const first = start === '1' ? 1 : 6;
  const entries: {title:string; kind:string}[] = [];
  const tests = () => entries.push({title:'Oral Test',kind:'oral_exam'},{title:'Written Test',kind:'written_exam'});
  for (let offset = 0; offset < 5; offset++) {
    const unit = first + offset;
    entries.push({title:`Unit ${unit} Preview`,kind:'class'});
    for(let item=1;item<=4;item++)entries.push({title:`Unit ${unit} Class ${item}`,kind:'class'});
    entries.push({title:`Unit ${unit} Review`,kind:'class'});
    if(offset===2)tests();
  }
  entries.push({title:'Star Event',kind:'star_event'});
  tests();
  return entries.map((entry,index)=>({...entry,sequence:index+1}));
}
