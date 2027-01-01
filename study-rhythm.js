'use strict';

// All times are measured in the visible app. The rest deadline continues while away.
const studyRhythm=(() => {
 const nudgeAfter=120_000;
 const restAfter=600_000;
 const restLength=60_000;
 let last=performance.now(), used=0, withoutStudy=0;
 let overlay=null, rest=null, studyRequired=false;
 const gateKey='kanji-master-study-required';
 try{studyRequired=sessionStorage.getItem(gateKey)==='1';}catch{}

 function setStudyRequired(value){
  studyRequired=value;
  try{
   if(value)sessionStorage.setItem(gateKey,'1');
   else sessionStorage.removeItem(gateKey);
  }catch{}
 }

 function confirmStageClear(){
  if(studyRequired){setStudyRequired(false);withoutStudy=0;}
 }

 function allowPlay(){
  if(!studyRequired)return true;
  if(document.querySelector('.study-play-notice[open]'))return false;
  const dialog=el('dialog',undefined,'study-rhythm-dialog study-play-notice');
  const title=el('h2','先に ステージで 学習しよう');
  title.id='study-play-notice-title';
  dialog.setAttribute('aria-labelledby',title.id);
  const close=btn('わかった',()=>dialog.close());
  close.autofocus=true;
  dialog.append(title,el('p','ステージを １つ クリアすると、また 遊べるよ。'),close);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
  return false;
 }

 function onStudyScreen(){
  if(app.classList.contains('settingsview')||app.querySelector('.secret-settings-dialog[open]'))return false;
  if(app.querySelector('.learningtop,.nb-question,.secret-walk,.cw-quiz,.world26 #question-panel:not([hidden])'))return true;
  const dig=world27Frame?.contentDocument;
  const flight=world28Frame?.contentDocument;
  return Boolean(dig?.querySelector('#dig:not([hidden])')&&!dig.querySelector('#end:not([hidden])')||
   flight?.querySelector('#question:not([hidden])'));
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
  areaEntry('nature');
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
  setStudyRequired(true);
  const dialog=show('そろそろ 漢字の 学習にもどらない？');
  const go=btn('漢字の 学習へ',()=>{
   withoutStudy=0;
   dismiss();
   returnToLearning();
  });
  go.autofocus=true;
  dialog.append(el('p','ステージを １つ クリアしてみよう。'),go);
  dialog.showModal();
 }

 function beginRest(){
  if(overlay)dismiss();
  withoutStudy=0;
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
  const music=cfg().sound&&cfg().volume>0?new Audio('assets/audio/study-rest.mp3?v=3748e46dc238'):null;
  rest={until:Date.now()+restLength,timer,time,notebook,question,media,music};
  if(music){
   music.loop=true;
   music.volume=.38*cfg().volume/100;
   music.play().catch(()=>{});
  }
 }

 function updateRest(){
  const remaining=Math.max(0,rest.until-Date.now());
  const seconds=Math.ceil(remaining/1000);
  rest.time.textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  rest.timer.style.setProperty('--remaining',String(remaining/restLength));
  if(remaining)return;
  const {notebook,question,media,music}=rest;
  music?.pause();
  rest=null;
  used=0;
  withoutStudy=0;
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
  if(onStudyScreen()||document.body.classList.contains('titlepage'))withoutStudy=0;
  else if(!overlay)withoutStudy+=elapsed;
  if(used>=restAfter){beginRest();return;}
  if(withoutStudy>=nudgeAfter&&!overlay&&!studyRequired)nudge();
 }

 document.addEventListener('visibilitychange',()=>{
  last=performance.now();
  if(rest)updateRest();
 });
 setInterval(update,250);
 return {allowPlay,confirmStageClear};
})();
