'use strict';

const candyWorld = (() => {
 const root='assets/world29/';
 const recipeById=new Map(candyRecipes.map(recipe=>[recipe.id,recipe]));
 const isCake=parts=>Array.isArray(parts)&&parts.length===candyCakeParts.length&&
  parts.every((part,group)=>Number.isInteger(part)&&part>=0&&part<candyCakeParts[group][1].length);
 const cakeKey=parts=>'cake-'+parts.join('-');
 const amount=value=>Number.isSafeInteger(value)&&value>0?value:0;
 const complete=index=>state.cleared.includes(secretStageIds.w29[index]);
 const accessible=index=>index===0||complete(index-1);
 const finished=()=>secretStageIds.w29.every((_,i)=>complete(i));
 const validRun=run=>{
  const stage=candyWorldStages[run?.level];
  if(!Number.isInteger(run?.level)||!stage||!accessible(run.level))return false;
  return Number.isInteger(run.step)&&run.step>=0&&run.step<stage.questions.length&&
   Array.isArray(run.order)&&run.order.length===stage.questions.length&&
   new Set(run.order).size===run.order.length&&run.order.every(n=>Number.isInteger(n)&&Boolean(stage.questions[n]));
 };
 let recipeId=null, ingredients=new Set(), design=[0,0,0], designHistory=[];
 let selected=null, removing=false, feedback='', hint=false;
 let takeOrder=null, collectionPage=0;
 const quizMotifs=['fruit-candy','butter-cookie','chocolate-bites','macarons','strawberry-tart','star-cake'];

 function normalize(){
  const previous=state.world29||{};
  const materials=Object.fromEntries(Object.keys(candyIngredients).map(id=>[id,amount(previous.materials?.[id])]));
  const goods=Object.fromEntries(candyRecipes.map(({id})=>[id,amount(previous.goods?.[id])]));
  const found=candyRecipes.filter(({id})=>goods[id]>0||(Array.isArray(previous.found)&&previous.found.includes(id))).map(({id})=>id);
  const cakes=[];
  for(const parts of Array.isArray(previous.cakes)?previous.cakes:[]){
   if(cakes.length<20&&isCake(parts)&&!cakes.some(entry=>cakeKey(entry)===cakeKey(parts)))cakes.push(parts.slice());
  }
  const limits=new Map([...Object.entries(goods),...cakes.map(parts=>[cakeKey(parts),1])]);
  const displays=candyShopSlots.map((_,i)=>{
   const id=previous.displays?.[i], remaining=limits.get(id);
   if(!remaining)return null;
   limits.set(id,remaining-1);
   return id;
  });
  const run=validRun(previous.run)?{...previous.run,answered:previous.run.answered===true}:null;
  state.world29={version:1,materials,goods,found,cakes,displays,run};
  return state.world29;
 }

 const bag=()=>state.world29;
 const config=()=>cfg();
 function image(group,id,alt=''){
  const im=el('img');
  im.src=root+group+'/'+id+'.webp';im.alt=alt;im.decoding='async';im.draggable=false;
  return im;
 }
 const plain=(text,fn,kind='')=>btn(text,fn,kind?'cw-'+kind:undefined);
 function back(){areaEntry('secret');}
 function status(panel,text=feedback){
  if(text){
   const line=el('p',text,'cw-status');line.setAttribute('role','status');panel.append(line);
  }
 }
 function shell(title,background,{map=false,previous=mapView,refresh=mapView}={}){
  clear();
  document.body.classList.add('world29-view');
  const screen=el('section',undefined,'cw-screen'+(map?' cw-map':''));
  screen.style.setProperty('--cw-scene','url("'+root+background+'.webp")');
  const top=el('div',undefined,'cw-top');
  const heading=el('div',undefined,'cw-heading');
  heading.append(el('h1',title));
  top.append(iconButton('もどる','back',previous,'cw-nav'),heading,
   iconButton('設定','settings',()=>settings(refresh),'cw-nav'));
  screen.append(top);
  app.append(screen);
  return screen;
 }
 function panel(screen,classes=''){
  const box=el('section',undefined,'cw-panel '+classes);
  screen.append(box);
  return box;
 }
 function row(...children){
  const box=el('div',undefined,'cw-row');
  box.append(...children);
  return box;
 }
 function position(button,[x,y]){
  button.style.left=x+'%';button.style.top=y+'%';
 }
 function screenChange(fn){
  feedback='';selected=null;removing=false;fn();
 }
 function mapView(){
  if(pendingGlobe('w29'))return globeAward('w29',pendingAreaGlobe('secret')?'secret':null,mapView);
  const screen=shell('WORLD 29　お菓子', 'map',{map:true,previous:back});
  const tracker=el('p',candyWorldStages.filter((_,i)=>complete(i)).length+' / 6 ステージ','cw-map-progress');
  screen.append(tracker);
  for(const [i,stage] of candyWorldStages.entries()){
   const b=plain('',()=>begin(i),'pin');
   b.append(el('strong',String(i+1)),el('span',stage.title));
   b.disabled=!accessible(i);
   if(complete(i))b.classList.add('cw-complete');
   b.setAttribute('aria-label',`ステージ ${i+1} ${stage.title}${complete(i)?' クリア':b.disabled?' ロック中':''}`);
   position(b,stage.position);screen.append(b);
  }
  const entries=[['工房',workshop,[45,84]],['図鑑',collection,[66,84]],['お菓子屋さん',shop,[83,84]]];
  for(const [name,fn,point] of entries){
   const b=plain(name,()=>screenChange(fn),'entrance');
   position(b,point);screen.append(b);
  }
 }
 function begin(level){
  if(!accessible(level))return;
  if(bag().run?.level!==level){
   const order=candyWorldStages[level].questions.map((_,i)=>i);
   bag().run={level,step:0,order,answered:false};
   save();
  }
  hint=false;feedback='';quiz();
 }
 function burst(choice,motif){
  for(let i=0;i<10;i++){
   const angle=i*Math.PI/5;
   const piece=image('recipe',motif);
   piece.className='cw-burst';
   piece.style.setProperty('--dx',(Math.cos(angle)*(58+i*3)).toFixed(1)+'px');
   piece.style.setProperty('--dy',(Math.sin(angle)*(50+i*2)).toFixed(1)+'px');
   piece.style.setProperty('--spin',(i*35-135)+'deg');
   piece.addEventListener('animationend',()=>piece.remove(),{once:true});
   choice.append(piece);
  }
 }
 function quiz(showBurst=false){
  const run=bag().run;
  if(!validRun(run))return mapView();
  const stage=candyWorldStages[run.level];
  const questionIndex=run.order[run.step];
  const [prompt,correct,...wrong]=stage.questions[questionIndex];
  const screen=shell(stage.title,'stage-'+(run.level+1),{refresh:quiz});
  const box=panel(screen,'cw-quiz');
  const progress=el('progress');
  progress.max=stage.questions.length;progress.value=run.step+Number(run.answered);
  progress.setAttribute('aria-label','正解した問題');
  const meter=row(el('strong',`${run.step+1} / ${stage.questions.length} 問`),progress);
  meter.classList.add('cw-quiz-progress');
  screen.querySelector('.cw-heading').append(meter);
  const question=el('h2');
  // A reading question itself never reveals the reading of the character being tested.
  const readings={雪:'ゆき',生地:'きじ',点:'てん',夜空:'よぞら',赤:'あか',光:'ひか',字:'じ',前:'まえ',丸:'まる',入:'い'};
  if(!prompt.includes('よみ')&&(config().rubyMode==='always'||hint)){
   let cursor=0;
   for(const match of prompt.matchAll(/生地|夜空|雪|点|赤|光|字|前|丸|入/g)){
    question.append(document.createTextNode(prompt.slice(cursor,match.index)));
    const ruby=el('ruby',match[0]);ruby.append(el('rt',readings[match[0]]));question.append(ruby);
    cursor=match.index+match[0].length;
   }
   question.append(document.createTextNode(prompt.slice(cursor)));
  }else question.textContent=prompt;
  box.append(question);
  const choices=[...wrong];choices.splice((questionIndex+run.level+1)%3,0,correct);
  const buttons=el('div',undefined,'cw-answers');
  const motif=quizMotifs[run.level];
  let correctChoice;
  for(const answer of choices){
   const choice=plain('',()=>{
    if(bag().run!==run||run.answered)return;
    const ok=answer===correct;
    logAnswer(run.level,questionIndex,ok);
    if(ok)run.answered=true;
    feedback=ok?'せいかい！':'もう一度 えらんでみよう。';
    save();playCue(ok?'correct':'wrong');quiz(ok);
   },'answer');
   const art=image('recipe',motif);
   art.className='cw-answer-art';
   choice.append(art,el('span',answer));
   choice.disabled=run.answered;
   if(run.answered&&answer===correct){
    correctChoice=choice;
    choice.classList.add('cw-answer-correct');
   }
   buttons.append(choice);
  }
  box.append(buttons);
  const actions=el('div',undefined,'cw-quiz-actions');
  const message=el('p',feedback,'cw-status');
  message.setAttribute('role','status');
  actions.append(message);
  box.append(actions);
  if(run.answered){
   const next=plain(run.step+1===stage.questions.length?'材料を 手に入れる':'つぎの問題',()=>advance(run),'primary');
   actions.append(next);
   if(showBurst){
    next.focus({preventScroll:true});
    if(config().animation!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches)burst(correctChoice,motif);
   }
  }else if(config().rubyMode==='hint'&&!prompt.includes('よみ')){
   actions.append(plain(hint?'ふりがなを けす':'ふりがなの ヒント',()=>{hint=!hint;quiz();}));
  }
 }
 function logAnswer(level,index,ok){
  const id=secretStageIds.w29[level]+':q'+(index+1);
  const rec=state.records[id]||(state.records[id]={attempts:0,correct:0,wrong:0,needsReview:false});
  rec.attempts++;rec[ok?'correct':'wrong']++;
  rec.needsReview=!ok;
  rec.last=new Date().toISOString();
 }
 function advance(run){
  if(bag().run!==run||!run.answered)return;
  const stage=candyWorldStages[run.level];
  hint=false;feedback='';
  if(run.step+1<stage.questions.length){
   run.step++;run.answered=false;save();quiz();return;
  }
  const before=total();
  for(const id of stage.materials)bag().materials[id]+=2;
  earnClear(secretStageIds.w29[run.level]);
  bag().run=null;
  save();playCue(['clear',...rewardCues(before,total())]);
  earnedMaterials(run.level,true);
 }
 function earnedMaterials(level,reveal=false){
  const stage=candyWorldStages[level];
  const screen=shell(stage.title,'stage-'+(level+1),{
   refresh:()=>earnedMaterials(level)
  });
  const box=panel(screen,'cw-result cw-award');
  const rewards=el('div',undefined,'cw-materials cw-award-row'+(reveal?' cw-award-reveal':''));
  for(const id of stage.materials){
   const item=el('div',undefined,'cw-award-item');
   item.append(image('ingredient',id),el('strong',candyIngredients[id]),el('span','＋２'));
   rewards.append(item);
  }
  box.append(el('h2','材料ゲット！'),rewards);
  if(pendingGlobe('w29')){
   box.append(plain('スノードームを 受け取る',mapView,'primary'));
  }else box.append(row(plain('工房へ',()=>screenChange(workshop),'primary'),plain('マップへ',mapView)));
 }
 function open(){
  const entry=areas.secret[1].find(([id])=>id==='w29');
  if(!conditionMet(entry[4]))return areaNotice('secret',entry[1],entry[4]);
  activeArea='secret';reviewing=false;
  normalize();
  recipeId=null;ingredients=new Set();design=[0,0,0];designHistory=[];
  feedback='';selected=null;removing=false;takeOrder=null;hint=false;collectionPage=0;
  mapView();
 }
 function recipeScreen(id){
  recipeId=id;
  ingredients=new Set();
  feedback='';
  workshop();
 }
 function workshop(){
  const screen=shell('お菓子工房','workshop',{refresh:workshop});
  const box=panel(screen,'cw-craft');
  const recipe=recipeById.get(recipeId);
  box.append(row(plain('レシピを えらぶ',()=>recipeScreen(null)),
   plain('自由デコレーション',()=>screenChange(decorate)),plain('材料を見る',pantry)));
  if(!recipe){
   const list=el('div',undefined,'cw-tray');
   list.setAttribute('aria-label','レシピ一覧');
   for(const entry of candyRecipes){
    const card=plain('',()=>recipeScreen(entry.id),'item');
    card.append(image('recipe',entry.id),el('strong',entry.name));
    if(!complete(entry.stage)){
     card.disabled=true;card.append(el('small','ステージ '+(entry.stage+1)+'で 解放'));
    }
    list.append(card);
   }
   box.append(el('h2','レシピ'),list);
   status(box);
   return;
  }
  box.append(el('h2',recipe.name),el('p','材料を ひとつずつ、作業台に 入れよう。'));
  const tray=el('div',undefined,'cw-materials');
  for(const id of recipe.materials){
   const card=plain('',()=>{
    if(ingredients.has(id))ingredients.delete(id);else ingredients.add(id);
    feedback='';workshop();
   },'item');
   card.append(image('ingredient',id),el('strong',candyIngredients[id]),el('small','持っている数 '+bag().materials[id]+' ／ 必要 1'));
   card.setAttribute('aria-pressed',String(ingredients.has(id)));
   card.disabled=bag().materials[id]<1;
   tray.append(card);
  }
  const isReady=()=>complete(recipe.stage)&&recipe.materials.every(id=>bag().materials[id]>0&&ingredients.has(id));
  const make=plain(recipe.action,()=>{
   if(!isReady())return;
   for(const id of recipe.materials)bag().materials[id]--;
   bag().goods[recipe.id]++;
   if(!bag().found.includes(recipe.id))bag().found.push(recipe.id);
   ingredients.clear();
   save();playCue('item');made(recipe);
  },'primary');
  make.disabled=!isReady();
  box.append(tray,el('p',ingredients.size?`作業台に入れた材料 ${ingredients.size} / ${recipe.materials.length}`:'作業台は からっぽです。'));
  if(recipe.materials.some(id=>bag().materials[id]<1)){
   const missing=recipe.materials.filter(id=>bag().materials[id]<1).map(id=>candyIngredients[id]).join('・');
   box.append(el('p','足りない材料 '+missing+' は「'+candyWorldStages[recipe.stage].title+'」で 集められるよ。'));
   box.append(plain('材料を 集めにいく',()=>begin(recipe.stage)));
  }
  box.append(make);status(box);
 }
 function pantry(){
  const screen=shell('材料を見る','workshop',{previous:workshop,refresh:pantry});
  const box=panel(screen,'cw-craft');
  const tray=el('div',undefined,'cw-tray');
  tray.setAttribute('aria-label','材料一覧');
  for(const [id,name] of Object.entries(candyIngredients)){
   const card=el('div',undefined,'cw-item');
   card.append(image('ingredient',id),el('strong',name),el('small',bag().materials[id]+' 個'));
   tray.append(card);
  }
  box.append(tray);
 }
 function made(recipe){
  const draw=()=>made(recipe);
  const screen=shell('お菓子が できたよ！','workshop',{previous:workshop,refresh:draw});
  const box=panel(screen,'cw-result');
  const product=image('recipe',recipe.id,recipe.name);product.className='cw-product';
  box.append(product,el('h2',recipe.name),el('p','図鑑に登録されました。'),
   row(plain('お店に 飾る',()=>screenChange(shop),'primary'),plain('図鑑を見る',()=>screenChange(collection)),plain('もう一度 作る',workshop)));
 }
 function cakeArt(parts){
  const cake=el('div',undefined,'cw-cake');
  cake.setAttribute('role','img');
  cake.setAttribute('aria-label',parts.map((value,group)=>candyCakeParts[group][1][value]).join('・'));
  for(const [group,value] of parts.entries()){
   const layer=image('party',group+'-'+value);
   layer.className='cw-layer cw-layer-'+group;
   if(group===2&&[3,4].includes(value))layer.classList.add('cw-layer-sprinkles');
   cake.append(layer);
  }
  return cake;
 }
 function decorate(){
  const screen=shell('自由デコレーション','workshop',{previous:workshop,refresh:decorate});
  const box=panel(screen,'cw-decorate');
  const showing=el('div',undefined,'cw-cake-view');showing.append(cakeArt(design));
  const options=el('div',undefined,'cw-cake-options');
  for(const [group,[name,labels]] of candyCakeParts.entries()){
   const list=el('div',undefined,'cw-tray');
   list.setAttribute('aria-label',name);
   options.append(el('h3',name),list);
   for(const [i,label] of labels.entries()){
    const card=plain('',()=>{
     if(design[group]!==i){
      designHistory.push(design.slice());
      design[group]=i;
     }
     feedback='';decorate();
    },'item');
    card.setAttribute('aria-pressed',String(design[group]===i));
    card.append(image('party',group+'-'+i),el('span',label));
    list.append(card);
   }
  }
  const undo=plain('ひとつ もどす',()=>{
   if(designHistory.length)design=designHistory.pop();
   feedback='';decorate();
  });
  undo.disabled=!designHistory.length;
  const reset=plain('はじめから',()=>{
   designHistory.push(design.slice());
   design=[0,0,0];feedback='';decorate();
  });
  const keep=plain('作品を 保存',()=>{
   const id=cakeKey(design);
   if(bag().cakes.some(parts=>cakeKey(parts)===id))feedback='この組み合わせは 保存ずみだよ。';
   else if(bag().cakes.length>=20)feedback='作品が20個になりました。図鑑の作品一覧から 片付けられます。';
   else{
    bag().cakes.push(design.slice());
    save();playCue('item');feedback='保存しました。お店に飾れるよ！';
   }
   decorate();
  },'primary');
  options.append(row(undo,reset,keep),el('small',`作品 ${bag().cakes.length} / 20`));
  status(options);
  box.append(showing,options);
 }
 function collection(){
  const screen=shell('お菓子図鑑','workshop',{refresh:collection});
  screen.classList.add('cw-collection');
  const recipes=candyRecipes.filter(({id})=>bag().found.includes(id));
  const entries=[
   ...recipes.map(recipe=>({name:recipe.name,art:()=>image('recipe',recipe.id),open:()=>recipeScreen(recipe.id)})),
   ...bag().cakes.map((parts,i)=>({name:'自由ケーキ '+(i+1),art:()=>cakeArt(parts),open:()=>removeCake(parts,i)})),
  ];
  const perPage=4;
  const pages=Math.max(1,Math.ceil(entries.length/perPage));
  collectionPage=Math.min(collectionPage,pages-1);
  const table=el('section',undefined,'cw-collection-table');
  table.setAttribute('aria-label','テーブルに並んだお菓子');
  const items=el('div',undefined,'cw-collection-items');
  for(const entry of entries.slice(collectionPage*perPage,(collectionPage+1)*perPage)){
   const item=plain('',entry.open,'collection-item');
   item.append(entry.art(),el('span',entry.name));
   items.append(item);
  }
  if(!entries.length)items.append(el('p','お菓子を 作ると、ここに 並ぶよ。','cw-collection-empty'));
  table.append(items);
  if(pages>1){
   for(const [delta,mark,label] of [[-1,'‹','前のお菓子'],[1,'›','次のお菓子']]){
    const turn=plain(mark,()=>{
     collectionPage+=delta;collection();
     const arrows=app.querySelectorAll('.cw-collection-arrow:not(:disabled)');
     arrows[delta===1?arrows.length-1:0]?.focus({preventScroll:true});
    },'collection-arrow');
    turn.setAttribute('aria-label',label);
    turn.disabled=delta<0?collectionPage===0:collectionPage===pages-1;
    table.append(turn);
   }
  }
  const count=el('p',`レシピ ${recipes.length} / ${candyRecipes.length}　作品 ${bag().cakes.length}`+
   (pages>1?`　${collectionPage+1} / ${pages} ページ`:''),'cw-collection-count');
  count.setAttribute('role','status');
  table.append(count);
  status(table);
  screen.append(table);
 }
 function removeCake(parts,index){
  const screen=shell('作品を 片付ける','workshop',{previous:collection,refresh:()=>removeCake(parts,index)});
  const box=panel(screen,'cw-result');
  box.append(cakeArt(parts),el('p',`自由ケーキ ${index+1} を、作品一覧とお店から 片付けますか？`),
   row(plain('もどる',collection),plain('片付ける',()=>{
    const id=cakeKey(parts);
    bag().cakes=bag().cakes.filter(work=>cakeKey(work)!==id);
    bag().displays=bag().displays.map(piece=>piece===id?null:piece);
    if(selected===id)selected=null;
    save();feedback='作品を 片付けました。';collection();
   },'primary')));
 }
 function product(id){
  const recipe=recipeById.get(id);
  if(recipe)return {name:recipe.name,art:image('recipe',id),count:bag().goods[id]};
  const index=bag().cakes.findIndex(parts=>cakeKey(parts)===id);
  if(index>=0)return {name:'自由ケーキ '+(index+1),art:cakeArt(bag().cakes[index]),count:1};
  return null;
 }
 function shop(){
  const screen=shell('自分のお菓子屋さん','shop',{refresh:shop});
  screen.classList.add('cw-shop');
  const slots=finished()?candyShopSlots:candyShopSlots.slice(0,6);
  for(const [i,spot] of slots.entries()){
   const id=bag().displays[i], item=product(id);
   const slot=plain('',()=>setDisplay(i),'slot');
   if(i>=6)slot.classList.add('cw-slot-side');
   slot.setAttribute('aria-label',`展示 ${i+1} ${item?.name||'空き'}`);
   if(item)slot.append(item.art);
   else if(selected)slot.append(el('span','＋'));
   slot.disabled=removing?!item:!selected;
   position(slot,spot);screen.append(slot);
  }
  const box=el('section',undefined,'cw-shop-panel');
  screen.append(box);
  const actions=row();
  const remove=plain(removing?'片付けを やめる':'片付ける',()=>{
   selected=null;removing=!removing;feedback='';shop();
  });
  remove.disabled=!bag().displays.some(Boolean);
  actions.append(remove);
  if(finished())actions.append(plain('注文を 見る',()=>screenChange(orders)));
  const ids=[...candyRecipes.filter(({id})=>bag().goods[id]>0).map(({id})=>id),...bag().cakes.map(cakeKey)];
  const hint=removing?'片付ける場所を タップ。':selected?'飾る場所を タップ。':ids.length?'飾りたいお菓子を えらぼう。':'工房で お菓子を 作ると 飾れるよ。';
  const message=el('p',feedback||hint);
  message.setAttribute('role','status');
  actions.prepend(message);
  box.append(actions);
  const list=el('div',undefined,'cw-tray');
  list.setAttribute('aria-label','飾れるお菓子');
  for(const id of ids){
   const item=product(id);
   const choice=plain('',()=>{
    removing=false;
    selected=selected===id?null:id;
    feedback='';shop();
   },'item');
   choice.setAttribute('aria-pressed',String(selected===id));
   choice.append(item.art,el('span',item.name));
   list.append(choice);
  }
  if(ids.length)box.append(list);
  else actions.append(plain('工房へ',workshop,'primary'));
 }
 function setDisplay(index){
  if(removing){
   bag().displays[index]=null;
   feedback='片付けました。';
  }else if(selected){
   const piece=product(selected);
   if(!piece?.count)return;
   const displays=bag().displays;
   const copies=displays.filter(id=>id===selected).length;
   if(displays[index]!==selected&&copies>=piece.count)displays[displays.indexOf(selected)]=null;
   displays[index]=selected;
   feedback='お店に 飾ったよ！';
  }else return;
  selected=null;removing=false;
  save();playCue('item');shop();
 }
 function orders(){
  if(!finished())return shop();
  const screen=shell('お菓子の 注文','shop',{previous:shop,refresh:orders});
  const box=panel(screen,'cw-result');
  if(takeOrder){
   box.append(el('h2','ありがとう！'),el('p',takeOrder+'を 受け取りました。'),
    plain('注文を えらぶ',()=>{takeOrder=null;orders();},'primary'));
   return;
  }
  box.append(el('p','見本と同じ お菓子を 作って、お客さんに とどけよう。'));
  const samples=el('div',undefined,'cw-materials');
  for(const id of candyOrderRecipes){
   const recipe=recipeById.get(id);
   const card=el('article',undefined,'cw-card');
   const hasSpare=()=>bag().goods[id]>bag().displays.filter(piece=>piece===id).length;
   const serve=plain('とどける',()=>{
    if(!hasSpare())return;
    bag().goods[id]--;
    takeOrder=recipe.name;
    save();playCue('item');orders();
   },'primary');
   serve.disabled=!hasSpare();
   card.append(image('recipe',id),el('strong',recipe.name),
    hasSpare()?serve:plain('工房で 作る',()=>recipeScreen(id)));
   samples.append(card);
  }
  box.append(samples);
 }
 return {open};
})();

function world29(){
 candyWorld.open();
}
