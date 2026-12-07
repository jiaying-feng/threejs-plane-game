import { Game } from './core/Game.js';
import { CONFIG } from './config.js';

const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');

hud.innerHTML = `
  <div class="stats">
    <div id="score">分数: 0</div>
    <div id="best-score">历史最高: 0</div>
    <div id="wave">波次: 0 · 难度: 1</div>
    <div id="hp">生命: 5</div>
    <div id="enemies">敌机: 0</div>
    <div id="combo">连击: x1.0 (0)</div>
    <div id="powerups">武器: 单发 · 护盾: 0 · 加速: 0.0s</div>
    <div id="items">道具 Z护盾:0 X武器:0 C加速:0 V回血:0 B炸弹:0 · 冷却:就绪</div>
    <div id="mission">任务: 等待波次开始</div>
    <div id="environment">环境: 标准</div>
  </div>
  <div id="bossbar" class="bossbar">
    <div class="bossbar-label"><span id="bossbar-name">BOSS</span><span id="bossbar-phase">阶段 1</span></div>
    <div class="bossbar-track"><div id="bossbar-fill" class="bossbar-fill"></div></div>
  </div>
  <div id="combo-pop" class="combo-pop"></div>
  <div id="crosshair" class="crosshair">
    <span class="cross-bracket tl"></span>
    <span class="cross-bracket tr"></span>
    <span class="cross-bracket bl"></span>
    <span class="cross-bracket br"></span>
    <span class="cross-dot"></span>
    <span class="cross-ring"></span>
    <span class="cross-hit"><i></i><i></i><i></i><i></i></span>
    <span id="crosshair-distance" class="cross-distance"></span>
  </div>
  <div id="hit-flash" class="hit-flash"></div>
  <div id="banner" class="banner"></div>
  <button id="tilt-toggle" class="tilt-toggle" type="button">启用体感</button>
  <button id="seed-toggle" class="seed-toggle" type="button">种子模式</button>
  <button id="sound-toggle" class="sound-toggle" type="button">音效开</button>
  <button id="focus-toggle" class="focus-toggle" type="button">聚焦 F</button>
  <button id="board-toggle" class="board-toggle" type="button">排行榜</button>
  <div id="tilt-meter" class="tilt-meter">
    <div class="tilt-deadzone"></div>
    <div id="tilt-dot" class="tilt-dot"></div>
  </div>
  <button id="item-toggle" class="item-toggle" type="button">
    <span class="item-toggle-label">道具</span>
    <span id="item-badges" class="item-badges"></span>
  </button>
  <div id="item-panel" class="item-panel">
    <div class="item-panel-title">道具选择 <span id="item-panel-cd"></span></div>
    <div class="item-grid">
      <button class="item-card" data-item="shield" type="button"><b>Z 护盾</b><span class="count">0</span></button>
      <button class="item-card" data-item="weapon" type="button"><b>X 武器</b><span class="count">0</span></button>
      <button class="item-card" data-item="speed" type="button"><b>C 加速</b><span class="count">0</span></button>
      <button class="item-card" data-item="heal" type="button"><b>V 回血</b><span class="count">0</span></button>
      <button class="item-card" data-item="bomb" type="button"><b>B 炸弹</b><span class="count">0</span></button>
    </div>
    <button id="item-resume" class="item-resume" type="button">继续游戏</button>
  </div>
  <div id="route-panel" class="route-panel">
    <div class="boss-reward-title">选择下一关航线</div>
    <div class="boss-reward-grid">
      <button type="button" data-route="safe">安全航线<small>敌机更少 · 掉落略降</small></button>
      <button type="button" data-route="danger">危险航线<small>敌机更多 · 精英与掉落提升</small></button>
    </div>
  </div>
  <div id="boss-reward" class="boss-reward">
    <div class="boss-reward-title">BOSS 击败 · 选择一项奖励</div>
    <div class="boss-reward-grid">
      <button type="button" data-reward="weapon">武器改装<small>伤害 +10%</small></button>
      <button type="button" data-reward="shield">护盾补给<small>护盾 +2</small></button>
      <button type="button" data-reward="score">分数加成<small>固定 +${CONFIG.score.bossScoreReward} 分</small></button>
    </div>
  </div>
  <div id="result-panel" class="result-panel">
    <div class="result-title">游戏结束</div>
    <div id="result-highlights" class="result-highlights"></div>
    <div id="achievements" class="achievements"></div>
    <div class="score-submit">
      <div class="score-submit-title">成绩记录（匿名上传全球排行榜）</div>
      <div id="local-best" class="local-best"></div>
      <div class="score-submit-row">
        <input id="player-name" class="player-name" type="text" maxlength="16" placeholder="输入昵称" autocomplete="nickname" />
        <button id="score-submit" type="button">保存成绩</button>
      </div>
      <div class="privacy-note">成绩与匿名玩家标识会上传至全球排行榜。请勿填写真实姓名、学号或联系方式。</div>
      <div id="submit-status" class="submit-status"></div>
    </div>
    <button id="result-restart" type="button">重新开始</button>
    <button id="result-board" type="button">查看排行榜</button>
  </div>
  <div id="board-panel" class="board-panel">
    <div class="board-head">
      <div class="board-title">全球排行榜</div>
      <button id="board-close" class="board-close" type="button">关闭</button>
    </div>
    <div id="board-count" class="board-count">累计玩家：--</div>
    <div id="board-status" class="board-status"></div>
    <div id="board-me" class="board-me"></div>
    <div class="board-columns"><span>排名</span><span>玩家</span><span>分数</span><span>波次</span></div>
    <div id="board-list" class="board-list"></div>
    <button id="board-refresh" type="button">刷新排行</button>
    <button id="copy-link" type="button">复制游戏链接</button>
    <button id="qr-toggle" type="button">显示手机扫码</button>
  </div>
  <div id="qr-panel" class="qr-panel">
    <div class="board-head">
      <div class="board-title">扫码在手机上游玩</div>
      <button id="qr-close" class="board-close" type="button">关闭</button>
    </div>
    <img id="qr-image" class="qr-image" alt="游戏访问二维码" />
    <div id="qr-url" class="qr-url"></div>
    <div id="qr-note" class="qr-note">扫描当前页面地址即可在手机打开游戏。</div>
    <button id="qr-copy" type="button">复制此地址</button>
  </div>
  <div class="hint">鼠标瞄准并驾驶 · 准星自动吸附 · 按住 F 聚焦 · 1/2/3 或滚轮切换武器 · 空格用最近道具 · Z/X/C/V/B 使用道具 · R 重开</div>
`;

const game = new Game(canvas, hud);
game.start();

window.__game = game;
