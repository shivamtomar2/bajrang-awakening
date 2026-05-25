const dom = require('jsdom');
const { JSDOM } = dom;

const html = `
<!DOCTYPE html>
<html>
<body>
    <div id="screenOverlay"></div>
    <h2 id="overlayTitle"></h2>
    <button id="restartBtn"></button>
    <div id="levelUpMenu" class="hidden"></div>
    <span id="karmaPointsUI"></span>
    <div id="upg-vitality"></div>
    <div id="upg-spirit"></div>
    <div id="upg-strength"></div>
    <span id="lvl-vitality"></span>
    <span id="lvl-spirit"></span>
    <span id="lvl-strength"></span>
    <span id="cost-vitality"></span>
    <span id="cost-spirit"></span>
    <span id="cost-strength"></span>
    <div id="mainMenu"></div>
    <button id="startBtn"></button>
    <span id="playerState"></span>
    <span id="fpsCounter"></span>
</body>
</html>
`;
const domInst = new JSDOM(html);
global.window = domInst.window;
global.document = domInst.window.document;
global.performance = { now: () => 0 };
global.requestAnimationFrame = () => {};
global.Image = domInst.window.Image;
global.Audio = domInst.window.Audio;

const fs = require('fs');
let code = fs.readFileSync('game.js', 'utf8');

// Mock canvas
global.document.getElementById = (id) => {
    if (id === 'gameCanvas') return { getContext: () => ({}), width: 800, height: 600 };
    return domInst.window.document.getElementById(id);
};

try {
    eval(code);
    console.log("Game.js evaluated successfully");
    console.log("Current state:", gameState);
    
    // Simulate player pressing enter near shrine
    gameState = 'playing';
    player.x = 100;
    platforms.push({ type: 'shrine', x: 100 });
    
    console.log("Pressing Enter near shrine...");
    const enterEvent = new domInst.window.KeyboardEvent('keydown', { key: 'Enter' });
    domInst.window.dispatchEvent(enterEvent);
    
    console.log("State after Enter:", gameState);
    console.log("Menu hidden?", domInst.window.document.getElementById('levelUpMenu').classList.contains('hidden'));
    
    console.log("Pressing ESC...");
    const escEvent = new domInst.window.KeyboardEvent('keydown', { key: 'Escape' });
    domInst.window.dispatchEvent(escEvent);
    
    console.log("State after ESC:", gameState);
    console.log("Menu hidden?", domInst.window.document.getElementById('levelUpMenu').classList.contains('hidden'));
    
} catch(e) {
    console.error("ERROR EVALUATING GAME.JS:", e);
}
