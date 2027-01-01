'use strict';

const candyWorldStages = [
 {
  title:'キャンディーの森', position:[15,77],
  materials:['sugar','syrup','colored-sugar'],
  questions:[
   ['「あかい あめ」の「あか」は どれ？','赤','白','青'],
   ['「青」の よみは どれ？','あお','しろ','あか'],
   ['雪のように □ い さとう。','白','赤','青'],
   ['「いろ」を あらわす 字は どれ？','色','玉','丸'],
   ['「丸い あめ」の「丸」の よみは？','まる','しろ','いろ'],
   ['「あめ玉」の「玉」の よみは？','だま','まる','いろ']
  ]
 },
 {
  title:'クッキーの村', position:[22,58],
  materials:['flour','eggs','butter'],
  questions:[
   ['かまどに □ をつける。','火','水','米'],
   ['「みず」を あらわす 字は？','水','火','麦'],
   ['生地を つくる 前に □ をあらう。','手','上','米'],
   ['「うえ」を あらわす 字は？','上','下','中'],
   ['「麦」の よみは？','むぎ','こめ','まめ'],
   ['「こめ」を あらわす 字は？','米','麦','豆']
  ]
 },
 {
  title:'チョコレートの川', position:[43,43],
  materials:['cacao','cream','sugar'],
  questions:[
   ['チョコレートの「あじ」に 合う 字は？','味','形','数'],
   ['「あぶら」を あらわす 字は？','油','湯','水'],
   ['「カカオ豆」の「豆」の よみは？','まめ','むぎ','こめ'],
   ['「こおり」を あらわす 字は？','氷','水','湯'],
   ['あたたかい □ で、チョコレートを とかす。','湯','氷','炭'],
   ['「炭」の よみは？','すみ','まめ','ゆ']
  ]
 },
 {
  title:'マカロンの丘', position:[55,58],
  materials:['egg-white','almond','colored-sugar'],
  questions:[
   ['「まるい かたち」の「かたち」は？','形','線','点'],
   ['「数」の よみは？','かず','かたち','くみ'],
   ['「二つで ひとくみ」の「くみ」は？','組','点','形'],
   ['「四角」の「角」の よみは？','かく','てん','せん'],
   ['小さな 丸い しるしの「てん」は？','点','角','線'],
   ['点と 点を つなぐ「せん」は？','線','形','点']
  ]
 },
 {
  title:'ケーキの花園', position:[78,56],
  materials:['flour','cream','strawberry'],
  questions:[
   ['いちごの □ が 赤くなった。','実','皮','箱'],
   ['「りんごの かわ」の「かわ」は？','皮','皿','実'],
   ['ケーキを □ にのせる。','皿','葉','緑'],
   ['ケーキを □ に入れて ふたをする。','箱','皿','葉'],
   ['「葉」の よみは？','は','み','かわ'],
   ['「みどり」を あらわす 字は？','緑','青','白']
  ]
 },
 {
  title:'星空のお菓子工房', position:[86,35],
  materials:['star-sugar','moon-chocolate','cream'],
  questions:[
   ['夜空に □ が 光る。','星','店','式'],
   ['「夜」の よみは？','よる','ほし','ひかり'],
   ['ランプの「ひかり」の「ひかり」は？','光','夜','星'],
   ['「おかしの みせ」の「みせ」は？','店','客','式'],
   ['「お客さん」の「客」の よみは？','きゃく','みせ','しき'],
   ['「おいわいの しき」の「しき」は？','式','星','店']
  ]
 }
];

const candyIngredients = {
 sugar:'砂糖', syrup:'フルーツシロップ', 'colored-sugar':'色砂糖',
 flour:'小麦粉', eggs:'卵', butter:'バター', cacao:'カカオ', cream:'生クリーム',
 'egg-white':'卵白', almond:'アーモンド粉', strawberry:'いちご',
 'star-sugar':'星の砂糖', 'moon-chocolate':'月のチョコ'
};

const candyRecipes = [
 ['fruit-candy','果実キャンディー','かためる',{sugar:2,syrup:1}],
 ['konpeito','彩り金平糖','かためる',{sugar:1,'colored-sugar':2}],
 ['butter-cookie','バタークッキー','焼く',{flour:2,butter:1,sugar:1}],
 ['egg-biscuit','たまごビスケット','焼く',{flour:1,eggs:2,butter:1,sugar:1}],
 ['chocolate-bites','ひとくちチョコ','冷やす',{cacao:2,sugar:1,butter:1}],
 ['truffles','トリュフ','冷やす',{cacao:1,cream:2,sugar:1}],
 ['macarons','マカロン','焼く',{'egg-white':1,almond:2,'colored-sugar':1,sugar:1}],
 ['meringue','花のメレンゲ','焼く',{'egg-white':2,sugar:1,'colored-sugar':1}],
 ['cream-cake','クリームケーキ','仕上げる',{flour:2,eggs:1,cream:2,sugar:1}],
 ['strawberry-tart','いちごタルト','仕上げる',{flour:1,butter:1,strawberry:2,cream:1}],
 ['star-cake','星のケーキ','飾る',{flour:1,eggs:1,cream:1,'star-sugar':2}],
 ['moon-dessert','月夜のショコラ','飾る',{'moon-chocolate':2,'star-sugar':1,cream:1,cacao:1}]
].map(([id,name,action,materials],index)=>({id,name,action,materials,stage:Math.floor(index/2)}));

const candyCakeParts = [
 ['生地',['プレーン','チョコ','いちご','抹茶']],
 ['クリーム',['生クリーム','いちご','抹茶','チョコクリーム']],
 ['トッピング',['いちご','チョコ','お花','カラフルシュガー','アラザン','マスカット','ブルーベリー','ラズベリー','フルーツミックス']]
];

// The first eight positions keep their saved display indices.
const candyShopSlots = [
 [19,50],[36,50],[53,50],[19,68],[36,68],[53,68],[81,45],[81,64],
 [73,31],[81,31],[89,31],[73,45],[89,45],[73,63],[89,63]
];
