'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const set = (id, value) => { $(id).textContent = value; };
  names.forEach((label, i) => $('scenario').add(new Option(label, i)));
  let clip, index, animation, result;
  const canvas = $('chart');
  const ctx = canvas.getContext('2d');
  function chart() {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio || 1;
    if (!w) return;
    if (canvas.width !== Math.round(w*ratio) || canvas.height !== Math.round(h*ratio)) {
      canvas.width = Math.round(w*ratio);
      canvas.height = Math.round(h*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.font = '12px system-ui';
    const x = i => 37 + i*(w-53)/450;
    function line(x1,y1,x2,y2,color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
    }
    function series(key, top, max, unit, color) {
      const y = i => top+80-80*clip.samples[i][key]/max;
      for (let j=0;j<=2;j++) {
        const pos = top+40*j;
        line(x(0),pos,x(450),pos,'#346063');
        ctx.fillStyle='#d2e8e4';
        ctx.fillText((max-j*max/2)+unit,0,pos+4);
      }
      ctx.lineWidth=2;
      ctx.strokeStyle=color;
      ctx.beginPath();
      for(let i=0;i<=index;i++)ctx.lineTo(x(i),y(i));
      ctx.stroke();
      ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(x(index),y(index),3,0,Math.PI*2);ctx.fill();
    }
    series('kmh',20,110,'','#73edcc');
    series('g',129,12,'g','#ffcf65');
    line(x(index),16,x(index),214,'#ffffff88');
    ctx.fillStyle='#d2e8e4';
    for(let i=0;i<=9;i+=3)ctx.fillText(i+'s',x(i*50)-6,235);
  }

  function paint(i) {
    index=i;
    $('seek').value=i;
    const sample=clip.samples[i];
    set('speed',Math.round(sample.kmh)+' km/h');
    set('force',sample.g.toFixed(2)+' g');
    set('clock',(sample.t/1000).toFixed(2)+' s');
    const hit=clip.alert>=0 && sample.t>=clip.alert;
    const state=hit ? (clip.crash?'Collision detected':'False alarm') :
      i===450 ? (clip.crash?'Missed collision':'No alert · correct') :
      i===0 ? 'Ready to replay' : sample.t<3000 ? 'Before the event' : 'Checking motion and speed';
    if ($('status').textContent!==state) set('status',state);
    chart();
  }
  function pause(){
    cancelAnimationFrame(animation);
    animation=null;
    set('play',index===450?'Replay':'Play trace');
  }
  function choose(kind, trial=-1) {
    clip=simulate(kind,trial,true);
    $('scenario').value=kind;
    paint(0);
    pause();
    const title=trial<0?'Example':'Trial '+trial;
    set('note',title+' · Expected '+(clip.crash?'alert':'no alert')+' · Event at 3 s · '+clip.peak.toFixed(2)+' g at event'+
      (clip.lostGps?' · GPS updates lost after 2 s':'')+
      (kind===3?' · Upload failure is tested in Android Practice.':''));
  }
  $('play').onclick=()=>{
    if(animation)return pause();
    if(index===450)paint(0);
    let previous=performance.now(), elapsed=index*20;
    set('play','Pause');
    function tick(now) {
      elapsed+=(now-previous)*Number($('pace').value);
      previous=now;
      const i=Math.min(450,Math.floor(elapsed/20));
      if(index!==i)paint(i);
      if(i===450)pause();
      else animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
  };
  $('reset').onclick=()=>{paint(0);pause();};
  $('seek').oninput=()=>{paint(Number($('seek').value));pause();};
  $('scenario').onchange=()=>choose(Number($('scenario').value));
  window.addEventListener('resize',chart);
  choose(0);

  function save(file, body) {
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([body],{type:file.endsWith('.csv')?'text/csv':'text/plain'}));
    link.download=file;link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  $('trace').onclick=()=>save('synthetic-'+clip.kind+'-'+(clip.trial<0?'example':clip.trial)+'.csv',
    'time_ms,g,speed_kmh,label\n'+clip.samples.map(s=>[s.t,s.g,s.fix?s.kmh:'',clip.crash?'synthetic_collision':'synthetic_ordinary'].join(',')).join('\n'));

  function show(data) {
    result=data;
    const {tp,fn,fp,tn}=data.counts;
    for(const [key,n] of Object.entries(data.counts))set(key,n.toLocaleString('en-US'));
    const pct=x=>(100*x).toFixed(2)+'%';
    const stats={Accuracy:pct((tp+tn)/data.rows.length),Sensitivity:pct(tp/(tp+fn)),Precision:pct(tp/(tp+fp)),
      'False positive rate':pct(fp/(fp+tn))};
    $('stats').replaceChildren();
    for(const [key,value] of Object.entries(stats)) {
      const box=document.createElement('span'), strong=document.createElement('strong');
      strong.textContent=value;box.append(key,strong);$('stats').append(box);
    }
    $('breakdown').replaceChildren();
    names.forEach((label,kind)=>{
      const errors=data.rows.filter(r=>r.kind===kind && ['fn','fp'].includes(r.outcome));
      const button=document.createElement('button'), count=document.createElement('span');
      count.textContent=errors.length+' / 1,000';
      button.append(label,count);button.disabled=!errors.length;
      button.onclick=()=>{
        choose(kind,errors[0].trial);
        $('play').focus();
        $('scenario').scrollIntoView({block:'center'});
      };
      $('breakdown').append(button);
    });
    $('results').hidden=false;
    $('download').disabled=$('report').disabled=false;
    set('progress','10,000 synthetic clips complete · Seed 20271209 · Event at 3 s, decision at 7 s for detections.');
  }
  $('run').onclick=()=>{
    $('run').disabled=true;
    set('progress','Evaluating synthetic traces…');
    let worker;
    const finish=()=>{worker?.terminate();$('run').disabled=false;};
    const fail=()=>{finish();set('progress','Batch interrupted. Reload and try again.');};
    try {
      worker=new Worker('lab-engine.js');
      worker.onmessage=e=>{finish();show(e.data);};
      worker.onerror=fail;
      worker.postMessage('run');
    } catch {fail();}
  };
  $('download').onclick=()=>save('synthetic-results.csv',
    'trial,scenario,label,speed_kmh,event_g,vibration_amplitude,gps_loss,alert_ms,outcome\n'+
    result.rows.map(r=>[r.trial,names[r.kind],r.crash?'collision':'ordinary',r.speed,r.peak,r.vibration,r.lostGps,r.alert<0?'':r.alert,r.outcome].join(',')).join('\n'));
  $('report').onclick=()=>save('simulation-report.txt',[
    'Crash-to-Care | Synthetic stress test only', $('progress').textContent,
    ...Array.from($('stats').children,el=>el.innerText),
    JSON.stringify(result.counts), 'Errors per scenario',
    ...Array.from($('breakdown').children,el=>el.innerText),$('batch').querySelector('.small').textContent,
  ].join('\n'));
})();
