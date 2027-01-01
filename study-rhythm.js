'use strict';

// All times are measured in the visible app. The rest deadline continues while away.
(() => {
 const nudgeAfter=120_000;
 const restAfter=600_000;
 const restLength=60_000;
 let last=performance.now(), used=0, optionUsed=0, optional=onOptionScreen();
 let overlay=null, rest=null;

 function onOptionScreen(){
  const dinosaurJournal=world27Frame?.contentDocument?.querySelector('#journal[open]');
  return Boolean(dinosaurJournal||app.querySelector('.roomcanvas,[data-study-option],.secret-settings-dialog[open]')||
   app.classList.contains('settingsview'));
 }

 function returnToLearning(){
  const candidates=[...new Set([activeArea,...areaOrder])].filter(Boolean);
  const destination=candidates.find(id=>(id!=='story'||storyUnlocked())&&areas[id][1].some(([worldId,,,,need])=>{
   if(!conditionMet(need))return false;
   if(customSecretWorlds.has(worldId))return !worldStagesCleared(worldId);
   return worldStudyProgress(worldId).rows.some(({stage,answered,total,cleared})=>
    stage&&(!cleared||answered<total)&&eligible(stage).some(target=>!state.earned.includes(stage.id+':'+target.wordId)));
  }));
  if(destination){areaEntry(destination);return;}
  if(worldStoryState().unlocked){
   const phase=worldStoryPhases.findIndex(phase=>phase.books.some(([id])=>
    worldStoryPages(id).some(stage=>eligible(stage).some(target=>!state.earned.includes(stage.id+':'+target.wordId)))));
   if(phase>=0){worldStoryMap(phase);return;}
  }
  review();
 }

 function show(title){
  const dialog=el('dialog',undefined,'study-rhythm-dialog');
  const heading=el('h2',title);
  heading.id='study-rhythm-title';
  dialog.setAttribute('aria-labelledby',heading.id);
  dialog.addEventListener('cancel',event=>event.preventDefault());
  dialog.append(heading);
  document.body.append(dialog);
  overlay=dialog;
  return dialog;
 }

 function dismiss(){
  const dialog=overlay;
  overlay=null;
  dialog.close();
  dialog.remove();
 }

 function nudge(){
  const dialog=show('そろそろ 漢字の 学習にもどらない？');
  const go=btn('漢字の 学習へ',()=>{
   optionUsed=0;
   dismiss();
   returnToLearning();
  });
  go.autofocus=true;
  dialog.append(el('p','まだ 学んでいない ところへ 行ってみよう。'),go);
  dialog.showModal();
 }

 function beginRest(){
  if(overlay)dismiss();
  optionUsed=0;
  const notebook=notebookClockSession;
  const question=app.querySelector('.nb-question');
  pauseNotebookClock(false);
  const media=[document,world27Frame?.contentDocument,world28Frame?.contentDocument]
   .flatMap(doc=>doc?[...doc.querySelectorAll('audio,video')]:[])
   .filter(node=>!node.paused&&!node.ended);
  for(const node of media)node.pause();
  candyWorld.setResting(true);
  stopAudio();

  const dialog=show('10分間 集中したね！ 目を休めよう！');
  dialog.dataset.studyRest='true';
  const timer=el('div',undefined,'study-rest-timer');
  timer.setAttribute('role','timer');
  timer.setAttribute('aria-label','休憩の残り時間');
  const time=el('strong','1:00');
  timer.append(time);
  dialog.append(el('p','画面から目をはなして、遠くを 見てみよう。'),timer);
  const heading=dialog.firstElementChild;
  heading.tabIndex=-1;
  dialog.showModal();
  heading.focus();
  rest={until:Date.now()+restLength,timer,time,notebook,question,media};
 }

 function updateRest(){
  const remaining=Math.max(0,rest.until-Date.now());
  const seconds=Math.ceil(remaining/1000);
  rest.time.textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  rest.timer.style.setProperty('--remaining',String(remaining/restLength));
  if(remaining)return;
  const {notebook,question,media}=rest;
  rest=null;
  used=0;
  optionUsed=0;
  dismiss();
  candyWorld.setResting(false);
  for(const node of media)if(node.isConnected&&!node.ended)node.play().catch(()=>{});
  if(notebook&&question?.isConnected)runNotebookClock(notebook);
 }

 function update(){
  const now=performance.now(),elapsed=now-last;
  last=now;
  if(rest){updateRest();return;}
  if(document.hidden)return;
  used+=elapsed;
  const nextOptional=onOptionScreen();
  if(nextOptional&&optional&&!overlay)optionUsed+=elapsed;
  if(!nextOptional)optionUsed=0;
  optional=nextOptional;
  if(used>=restAfter){beginRest();return;}
  if(optionUsed>=nudgeAfter&&!overlay)nudge();
 }

 document.addEventListener('visibilitychange',()=>{
  last=performance.now();
  if(rest)updateRest();
 });
 setInterval(update,250);
})();
