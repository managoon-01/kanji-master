'use strict';

let disposeSecretWalk = null;

function startSecretWalk(level) {
 const worldId = level.id.slice(0, 3);
 const entry = areas.secret[1].find(([id]) => id === worldId);
 if (!entry || !conditionMet(entry[4])) return areaEntry('secret');
 const worldStages = stages.filter(s => s.id.startsWith(worldId+'-'));
 const status = stageStatus(level, worldStages.indexOf(level), worldStages);
 if (status === 'locked' || status === 'excluded') return world(worldId);

 reviewing = false;
 stage = level;
 activeArea = 'secret';
 const eligibleTargets = eligible(level);
 const answered = new Set(state.earned);
 const outstanding = eligibleTargets.filter(t => !answered.has(recordKey(t)));
 if (!outstanding.length && !state.cleared.includes(level.id)) return finish();
 const targets = (outstanding.length ? outstanding : eligibleTargets).slice(0, cfg().count || undefined);
 clear();
 document.body.classList.add('secret-walk-view');

 const board = el('section', undefined, 'secret-walk');
 const fallback = el('img', undefined, 'secret-walk-backdrop');
 fallback.alt = '';
 fallback.src = level.image;
 const video = el('video', undefined, 'secret-walk-video');
 video.muted = true;
 video.defaultMuted = true;
 video.playsInline = true;
 video.preload = 'auto';
 const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 let stillMode = !!reduceMotion;
 video.hidden = stillMode;
 if (!stillMode) video.src = level.walkVideo;

 const toolbar = el('div', undefined, 'secret-walk-toolbar');
 toolbar.classList.add('secret-nav-header');
 const heading = el('div',undefined,'secret-nav-heading');
 heading.append(el('h1',level.title));
 const back = secretControl('もどる','back',()=>world(worldId));
 const skip = btn('次の問題へ', () => stop());
 const configure=()=>secretSettings(syncMusic,()=>{
  if(moving&&!stillMode){video.play()?.catch(switchToStills);waitForPlayback();}
 },()=>{
  if(moving&&!stillMode){video.pause();clearTimeout(loadTimer);}
 },true);
 const tools=el('div',undefined,'secret-nav-tools');
 tools.append(skip);
 heading.append(tools);
 toolbar.append(back,heading,secretControl('設定','settings',configure));

 const panel = el('section', undefined, 'secret-walk-panel');
 panel.hidden = true;
 panel.setAttribute('aria-label', '漢字の問題');
 board.append(fallback, video, toolbar, panel);
 app.append(board);
 resumeLearning = configure;

 let index = 0;
 let frame = 0;
 let feedbackTimer;
 let loadTimer;
 let moving = false;
 const castle = worldId === 'w25';
 const bgm = castle ? new Audio('assets/audio/w25-castle-bgm.mp3?v=7a86271307b9') : null;
 if(bgm)bgm.loop=true;
 function syncMusic(){
  if(!bgm)return;
  bgm.volume=cueBaseGain*.60*Number(cfg().volume)/100;
  if(cfg().sound&&bgm.volume)bgm.play()?.catch(()=>{});
  else bgm.pause();
 }
 syncMusic();
 const previousTarget = level.targets[level.targets.indexOf(targets[0])-1];
 const startAt = outstanding.length && answered.has(level.id+':'+previousTarget?.wordId) ? previousTarget.walk.time : 0;
 let initialSeek = startAt > 0;

 function seek(time) {
  if (video.readyState >= 1 && Number.isFinite(video.duration)) {
   video.currentTime = Math.min(time, video.duration);
  }
 }
 function seekStart() {
  if (initialSeek) {
   seek(startAt);
   initialSeek = false;
  }
 }
 function cleanMotion() {
  cancelAnimationFrame(frame);
  clearTimeout(loadTimer);
 }
 function switchToStills() {
  if (!board.isConnected) return;
  stillMode = true;
  video.hidden = true;
  stop();
 }
 function waitForPlayback() {
  clearTimeout(loadTimer);
  loadTimer = setTimeout(switchToStills, 5500);
 }
 function watch() {
  if (!moving || !board.isConnected) return;
  if (index < targets.length && video.currentTime >= targets[index].walk.time) stop();
  else frame = requestAnimationFrame(watch);
 }
 function walk() {
  if (!board.isConnected) return;
  moving = true;
  panel.hidden = true;
  skip.hidden = false;
  skip.textContent = index === targets.length ? '結果へ' : '次の問題へ';
  skip.focus({preventScroll:true});
  if (stillMode || video.error) return switchToStills();
  if (video.readyState >= 1) seekStart();
  waitForPlayback();
  const playback = video.play();
  playback?.catch(switchToStills);
  frame = requestAnimationFrame(watch);
 }
 function stop() {
  if (!moving || !board.isConnected) return;
  moving = false;
  cleanMotion();
  video.pause();
  if (index >= targets.length) return finish();
  const target = targets[index];
  fallback.src = target.walk.poster;
  if (!stillMode && video.readyState < 2) {
   stillMode = true;
   video.hidden = true;
  }
  if (!stillMode && Math.abs(video.currentTime-target.walk.time) > .08) seek(target.walk.time);
  skip.hidden = true;
  question(target);
 }
 function question(target) {
  const {prompt, format, options, answer} = target.walk;
  const typed = format === 'kana';
  const progress = el('p', (index+1)+'問目 / '+targets.length+'問');
  const title = el('h2');
  title.append(clueText({clueRuby:prompt}));
  title.tabIndex = -1;
  const choices = el('div', undefined, 'secret-walk-choices');
  choices.id = 'secret-walk-choices';
  choices.hidden = typed;
  const feedback = el('p', '', 'secret-walk-feedback');
  feedback.setAttribute('role','status');
  const controls = [];
  let solved = false;
  let composing = false;
  let field;

  function submit(value) {
   if (solved || panel.hidden || !board.isConnected) return;
   if (!value.trim()) {
    feedback.textContent = '答えを 入力してね。';
    return;
   }
   const normalized = typed
    ? value.normalize('NFKC').replace(/\s/gu,'').replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0x60))
    : value;
   const correct = normalized === answer;
   const before = total();
   record(target, correct);
   if (!correct) {
    feedback.textContent = 'もういちど 考えてみよう。';
    playCue(castle ? 'castleWrong' : 'wrong');
    return;
   }
   solved = true;
   controls.forEach(control => { control.disabled = true; });
   earnAnswer(recordKey(target), false);
   save();
   playCue([castle ? 'castleCorrect' : 'correct', ...rewardCues(before,total())]);
   feedback.dataset.correct = 'true';
   feedback.textContent = '正解！　'+answer;
   feedbackTimer = setTimeout(() => { index += 1; walk(); },900);
  }

  for (const option of options) {
   const choice = btn(option, () => submit(option));
   controls.push(choice);
   choices.append(choice);
  }

  panel.replaceChildren(progress,title);
  if (typed) {
   const form = el('form');
   form.className = 'secret-walk-entry';
   const label = el('label','ひらがなで 入力');
   label.htmlFor = 'secret-walk-kana';
   field = el('input');
   field.id = label.htmlFor;
   field.lang = 'ja';
   field.autocomplete = 'off';
   field.spellcheck = false;
   field.maxLength = 40;
   field.addEventListener('compositionstart', () => { composing = true; });
   field.addEventListener('compositionend', () => { composing = false; });
   field.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (composing || event.isComposing || event.keyCode === 229)) event.preventDefault();
   });
   form.onsubmit = event => { event.preventDefault(); if (!composing) submit(field.value); };
   const send = el('button','答える','primary');
   send.type = 'submit';
   form.append(label,field,send);
   const hint = btn('三択ヒントを出す', () => {
    choices.hidden = !choices.hidden;
    hint.setAttribute('aria-expanded',String(!choices.hidden));
    hint.textContent = choices.hidden ? '三択ヒントを出す' : '三択ヒントを閉じる';
   },'secret-walk-hint');
   hint.setAttribute('aria-expanded','false');
   hint.setAttribute('aria-controls',choices.id);
   controls.push(field,send,hint);
   panel.append(form,hint);
  }
  panel.append(choices,feedback);
  panel.hidden = false;
  title.focus({preventScroll:true});
 }

 video.addEventListener('loadedmetadata',seekStart);
 video.addEventListener('playing',() => clearTimeout(loadTimer));
 video.addEventListener('waiting',() => { if (moving) waitForPlayback(); });
 video.addEventListener('ended',stop);
 video.addEventListener('error',switchToStills);
 disposeSecretWalk = () => {
  moving = false;
  cleanMotion();
  clearTimeout(feedbackTimer);
  video.pause();
  video.removeAttribute('src');
  if (bgm) {
   bgm.pause();
   bgm.removeAttribute('src');
   bgm.load();
  }
 };
 walk();
}
