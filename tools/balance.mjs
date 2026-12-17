// node tools/balance.mjs [布局数]。同一对布局交换先后手，双方使用相同策略。
import model from '../src/scenes/airplane-model.js';
import cards from '../src/scenes/cards.js';
import fox from '../src/scenes/fox.js';

function duel(seed,first,salt,stats) {
  const {player,enemy}=model.createMatch(seed);
  const publicRng=model.createRng(seed^salt^0x387cb574);
  const sides=[player,enemy].map((board,k)=>({
    match:{enemy:board,player:k?player:enemy,rng:model.createRng(seed^(k?837899:127891))},
    fox:cards.hand(),foxRng:model.createRng(seed^(k?719003:996633)),
    foxDraw:model.createRng(seed^salt^0xd4a55a18),aiClicks:0
  }));
  let turn=first,previous,trailing=null;
  for(let shots=1;shots<=240;shots++) {
    const a=sides[turn], b=sides[1-turn], board=a.match.player;
    const plan=fox.prepare(a), id=plan.card?.id;
    const p={x:plan.index%10,y:Math.floor(plan.index/10)};
    const result=id==='cross'?cards.spread(board,p):model.fire(board,p.x,p.y);
    a.aiClicks++;
    a.lastAi={skipped:id==='skip'};
    if(board.destroyed===3) return {turn,shots,trailing};
    if(result.state==='destroy'){
      if(trailing===null) trailing=1-turn;
      fox.loot(b,result.down||1);
    }
    if(!cards.untilDrop(shots)){
      previous=cards.airDrop(publicRng,previous);
      if(stats) stats[previous.tier+1]++;
      for(const s of sides) cards.supply(s.fox,fox.choose(s,previous.options));
    }
    if(!a.lastAi.skipped) turn=1-turn;
  }
  throw Error('对局没有正常结束');
}

const pairs=Number(process.argv[2]||3000), tiers=[0,0,0];
let firstWins=0, comeback=0, fellBehind=0, changes=0, length=0;
for(let i=1;i<=pairs;i++) for(let first=0;first<2;first++){
  const seed=Math.imul(i+Number(process.argv[3]||0),2654435761);
  const game=duel(seed,first,0,tiers);
  firstWins+=Number(game.turn===first);
  length+=game.shots;
  if(game.trailing!==null){
    fellBehind++;
    comeback+=Number(game.trailing===game.turn);
  }
  changes+=Number(game.turn!==duel(seed,first,0x379ac132).turn);
}
const games=pairs*2;
console.log({games,firstWins,comeback,fellBehind,changes,averageShots:length/games,tiers});
