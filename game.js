/**
 * Bajrang: The Awakening - Core Game Engine (Gold Master Level Edition)
 * Mythology 2D action platformer with Gada combat, GOW-inspired fiery trails,
 * 'Rudra Awakening Mode', parrying Spin Shield, flickering diyas, HUD Mini-Map,
 * anchored standing combat strikes, and a 3-Level Souls-like progression system.
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// PERFORMANCE HACK: Globally disable expensive Canvas shadowBlur for 60FPS!
Object.defineProperty(CanvasRenderingContext2D.prototype, 'shadowBlur', {
    get: function() { return 0; },
    set: function(val) { /* ignore */ }
});

// UI DOM Elements
const fpsCounter = document.getElementById('fpsCounter');
const playerStateDisplay = document.getElementById('playerState');
const screenOverlay = document.getElementById('screenOverlay');
const overlayTitle = document.getElementById('overlayTitle');
const restartBtn = document.getElementById('restartBtn');

// Shrine UI Variables
let levelUpMenu, karmaPointsUI, upgRows, lvlSpans, costSpans;
let selectedUpgrade = 0; // 0=Vit, 1=Spirit, 2=Str
const mainMenu = document.getElementById('mainMenu');
const startBtn = document.getElementById('startBtn');

// Core Physics Config
const GRAVITY = 0.55;
const FRICTION = 0.85;

// Screen Shake Variables
let shakeTime = 0;
let shakeIntensity = 0;

// Camera System (Viewport scroll limits updated per level layout)
const camera = {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height,
    viewportMinX: 0,
    viewportMaxX: 2200, // Level 1 default bounds
    smoothness: 0.08
};

const keys = {
    a: false,
    d: false,
    w: false,
    j: false,     // Mace Strike
    q: false,     // Ground Slam
    e: false,     // Spin Shield
    b: false,     // Parry / Block
    k: false,     // Wind Flight (Hold)
    u: false,     // Chakra Projectile
    i: false,     // Blade Projectile
    r: false,     // Ultimate Ability
    l: false,     // Dash Evade
    shift: false, // Rudra Awakening Mode
    sprint: false // Double-tap sprint
};

let lastKeyTap = '';
let lastKeyTime = 0;

// Hitstop (Impact freeze frames)
let hitstopFrames = 0;

// Level Progression States
let gameState = 'menu'; // 'menu', 'playing', 'gameover', 'victory'
let currentLevel = 1;
let levelTransitionActive = false;
let levelTransitionTimer = 0;
let isVictory = false;
let cutsceneActive = false;
let cutsceneTimer = 0;

// Dynamic Entity Arrays
let platforms = [];
let diyas = [];
let enemies = [];
let projectiles = [];
let shockwaves = [];
let particles = [];
let floatingTexts = [];
let karmaOrbs = [];
let healthOrbs = [];
let vanaraAllies = [];

// Floating Text Class for Damage Numbers
class FloatingText {
    constructor(x, y, text, color, size) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.size = size;
        this.life = 45;
        this.maxLife = 45;
        this.vy = -1.5;
        this.vx = (Math.random() - 0.5) * 2;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;
    }
    draw(ctx, camX) {
        const alpha = Math.max(0, this.life / this.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.color;
        ctx.font = `bold ${this.size}px 'Metamorphous', serif`;
        ctx.textAlign = 'center';
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.fillText(this.text, this.x - camX, this.y);
        ctx.restore();
    }
}
let player = null;

// -------------------------------------------------------------
// PARTICLE SYSTEM 
// -------------------------------------------------------------
class Particle {
    constructor(x, y, dx, dy, color, size, life, isWind = false, isLightning = false) {
        this.x = x;
        this.y = y;
        this.dx = dx;
        this.dy = dy;
        this.color = color;
        this.size = size;
        this.life = life;
        this.maxLife = life;
        this.isWind = isWind; 
        this.isLightning = isLightning; 
    }

    update() {
        this.x += this.dx;
        this.y += this.dy;
        
        if (this.isWind) {
            this.dy -= 0.08; 
            this.dx += (Math.random() - 0.5) * 0.5;
        } else if (this.isLightning) {
            this.dx += (Math.random() - 0.5) * 2.5;
            this.dy += (Math.random() - 0.5) * 2.5;
            this.dy -= 0.05; 
        } else {
            this.dy += 0.16; 
        }
        this.life--;
    }

    draw(ctx, camX) {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.beginPath();
        
        if (this.isWind) {
            ctx.arc(this.x - camX, this.y, this.size * 1.5, 0, Math.PI * 2);
        } else if (this.isLightning) {
            ctx.rect(this.x - camX, this.y, this.size * 2, this.size * 2);
        } else {
            ctx.arc(this.x - camX, this.y, this.size, 0, Math.PI * 2);
        }
        
        ctx.fill();
        ctx.restore();
    }
}

// -------------------------------------------------------------
// SHOCKWAVE SYSTEM 
// -------------------------------------------------------------
class Shockwave {
    constructor(x, y, dx, damage, color = '#ffd700', isPlayer = true) {
        this.x = x;
        this.y = y;
        this.width = 40;
        this.height = 30;
        this.dx = dx;
        this.damage = damage;
        this.life = 40; 
        this.glowColor = color;
        this.isPlayer = isPlayer;
    }

    update() {
        this.x += this.dx;
        this.life--;

        if (Math.random() > 0.4) {
            particles.push(new Particle(
                this.x + this.width/2,
                this.y + this.height - 2,
                (Math.random() - 0.5) * 2,
                -Math.random() * 3 - 1,
                this.glowColor,
                Math.random() * 3 + 2,
                Math.random() * 15 + 10
            ));
        }
    }

    draw(ctx, camX) {
        ctx.save();
        ctx.strokeStyle = this.glowColor;
        ctx.lineWidth = 4;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.glowColor;

        ctx.beginPath();
        const drawX = this.x - camX;
        ctx.moveTo(drawX, this.y + this.height);
        ctx.lineTo(drawX + this.width/2, this.y + (Math.random() * 10));
        ctx.lineTo(drawX + this.width, this.y + this.height);
        ctx.stroke();

        ctx.restore();
    }
}

// -------------------------------------------------------------
// PROJECTILE CLASS 
// -------------------------------------------------------------
class Projectile {
    constructor(x, y, dx, color, damage, isPlayerChakra = true) {
        this.x = x;
        this.y = y;
        this.width = 24;
        this.height = 24;
        this.dx = dx;
        this.color = color;
        this.damage = damage;
        this.isPlayerChakra = isPlayerChakra;
        this.life = 100;
        this.angle = 0;
    }

    update() {
        this.x += this.dx;
        // Only spin if not player's arrow or if it is a spinning blade
        if (!this.isPlayerChakra || this.isBlade) this.angle += 0.35; 
        this.life--;

        if (this.x < 0 || this.x > camera.viewportMaxX) {
            this.life = 0;
        }

        if (this.isBlade) {
            // Find nearest enemy and curve towards them slightly!
            let nearestEnemy = null;
            let minDist = 300;
            if (typeof enemies !== 'undefined') {
                enemies.forEach(enemy => {
                    if (!enemy.isDead && !enemy.invulnerable) {
                        const dist = Math.hypot((enemy.x + enemy.width/2) - this.x, (enemy.y + enemy.height/2) - this.y);
                        if (dist < minDist && (this.dx > 0 ? enemy.x > this.x : enemy.x < this.x)) {
                            minDist = dist;
                            nearestEnemy = enemy;
                        }
                    }
                });
            }
            if (nearestEnemy) {
                const targetY = nearestEnemy.y + nearestEnemy.height/2;
                if (targetY < this.y) this.y -= 3.5;
                else if (targetY > this.y) this.y += 3.5;
            }
        }

        for (let plat of platforms) {
            if (plat.type !== 'altar' && plat.type !== 'portal' &&
                this.x < plat.x + plat.width &&
                this.x + this.width > plat.x &&
                this.y < plat.y + plat.height &&
                this.y + this.height > plat.y) {
                this.life = 0;
                this.spawnSplatParticles();
            }
        }
    }

    spawnSplatParticles() {
        for (let i = 0; i < 8; i++) {
            particles.push(new Particle(
                this.x + this.width/2,
                this.y + this.height/2,
                (Math.random() - 0.5) * 5 - (this.dx * 0.1),
                (Math.random() - 0.5) * 5,
                this.color,
                Math.random() * 3 + 1.5,
                Math.random() * 12 + 10
            ));
        }
    }

    draw(ctx, camX) {
        ctx.save();
        
        const drawX = this.x + this.width/2 - camX;
        const drawY = this.y + this.height/2;
        ctx.translate(drawX, drawY);
        
        if (this.isBlade) {
            ctx.rotate(this.angle);
            ctx.shadowBlur = 0;
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.moveTo(0, -18);
            ctx.quadraticCurveTo(18, 0, 0, 18);
            ctx.quadraticCurveTo(8, 0, 0, -18);
            ctx.fill();
        } else if (this.isPlayerChakra) {
            // It's an Arrow, so point towards velocity
            this.angle = this.dx > 0 ? 0 : Math.PI;
            ctx.rotate(this.angle);
            
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.color;
            ctx.fillStyle = this.color;
            ctx.strokeStyle = this.color;

            // Shaft
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
            
            // Arrowhead
            ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(20, 0); ctx.lineTo(12, 4); ctx.fill();
            
            // Fletching (Feathers)
            ctx.strokeStyle = '#ffffff';
            ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-18, -4); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-18, 4); ctx.stroke();

        } else {
            ctx.rotate(this.angle);
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.color;
            ctx.fillStyle = this.color;

            // Enemy projectile (spinning star/rock)
            ctx.beginPath();
            ctx.moveTo(-16, 0);
            ctx.lineTo(16, -4);
            ctx.lineTo(16, 4);
            ctx.closePath();
            ctx.fill();
        }

        ctx.restore();
    }
}

// -------------------------------------------------------------
// PLAYER CLASS (Lord Hanuman)
// -------------------------------------------------------------
class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y; // Depth on the lane (Z-axis in 3D)
        this.altitude = 0; // Height off the floor (Y-axis in 3D)
        this.width = 44;
        this.height = 70;
        this.vx = 0;
        this.vy = 0; // Velocity for depth movement
        this.valtitude = 0; // Velocity for jump/gravity
        this.speed = 5.2;
        this.jumpForce = 12.5;
        this.grounded = false;

        // Stats (Divine Vigor and Wind Prana)
        this.maxHp = 100;
        this.hp = 100;
        this.maxPrana = 100;
        this.prana = 100;
        
        this.maxRage = 100;
        this.rage = 0;
        this.isUltimate = false;
        this.ultimateTimer = 0;
        
        // Progression Stats
        this.karma = 0;
        this.strengthLevel = 1;
        this.vitalityLevel = 1;
        this.spiritLevel = 1;
        this.hasDoubleJumped = false;

        // Special Rudra Mode States
        this.isRudraMode = false;
        this.rudraCooldown = 0;

        // Gada Spin Shield State
        this.isShielding = false;
        this.shieldAngle = 0;

        // Visual Custom Attributes
        this.facing = 'right';
        this.state = 'idle'; // 'idle', 'run', 'jump', 'flight', 'attack', 'slam', 'shield', 'hurt', 'dead'
        
        // Upgraded Snappy Strike Attributes (Anticipation-Strike-Recovery physics)
        this.isAttacking = false;
        this.attackTimer = 0;
        this.attackDuration = 24; 
        this.attackCooldown = 0;
        this.comboCount = 0;
        this.comboResetTimer = 0;

        // Ground Slam Gada Strike attributes
        this.isSlamming = false;
        this.slamTimer = 0;
        this.slamCooldown = 0;

        // Ranged Attack Cooldown
        this.chakraCooldown = 0;

        // Wind Flight attributes
        this.isFlying = false;
        this.flightTimer = 0;

        // Dash attributes
        this.isDashing = false;
        this.dashTimer = 0;
        this.dashCooldown = 0;

        // Hurt state
        this.hurtTimer = 0;
        this.invulnerable = false;
        this.invulnerableTimer = 0;

        // Mahima Siddhi (Giant Growth)
        this.isGiant = false;
        this.giantTimer = 0;
        this.wasGroundedLastFrame = true; // To detect landing stomps!

        // Wind Gliding state
        this.isGliding = false;

        // Tail animation sway
        this.tailAngle = 0;
        
        // Advanced Combat States
        this.wasShielding = false;
        this.parryWindow = 0;
        
        this.isGrappling = false;
        this.grappleTarget = null;
        this.grappleTimer = 0;
    }

    update() {
        if (this.hp <= 0) {
            this.state = 'dead';
            return;
        }

        // Ocean Pitfall Death check
        if (this.y > canvas.height + 50) {
            this.takeDamage(100, this.x);
            return;
        }

        // Cooldown ticks
        if (this.attackCooldown > 0) this.attackCooldown--;
        if (this.comboResetTimer > 0) {
            this.comboResetTimer--;
            if (this.comboResetTimer === 0) this.comboCount = 0;
        }
        if (this.dashCooldown > 0) this.dashCooldown--;
        if (this.slamCooldown > 0) this.slamCooldown--;
        if (this.chakraCooldown > 0) this.chakraCooldown--;
        if (this.rudraCooldown > 0) this.rudraCooldown--;
        if (this.invulnerableTimer > 0) {
            this.invulnerableTimer--;
            if (this.invulnerableTimer === 0) this.invulnerable = false;
        }

        // Lock inputs during transitions or victory Altar cutscenes
        if (cutsceneActive || levelTransitionActive) {
            this.vx = 0;
            this.vy = 0;
            this.state = 'flight';
            return;
        }

        // RUDRA MODE CONTROLLER (Shift key toggle)
        if (keys.shift && this.rudraCooldown === 0 && !this.isAttacking && !this.isSlamming && !this.isShielding) {
            this.rudraCooldown = 40; 
            if (this.isRudraMode) {
                this.isRudraMode = false;
                triggerScreenShake(10, 3);
            } else if (this.prana >= 25) {
                this.isRudraMode = true;
                triggerScreenShake(25, 9);
                
                // Explode massive saffron aura sparks
                for (let i = 0; i < 30; i++) {
                    particles.push(new Particle(
                        this.x + this.width/2,
                        this.y + this.height/2,
                        (Math.random() - 0.5) * 10,
                        (Math.random() - 0.7) * 10 - 2,
                        '#d50000', 
                        Math.random() * 5 + 3,
                        Math.random() * 25 + 15,
                        false,
                        true 
                    ));
                }
            }
        }

        // DRAIN PRANA IF RUDRA MODE ACTIVE
        if (this.isRudraMode) {
            this.prana -= 0.25; 
            if (this.prana <= 1) {
                this.isRudraMode = false; 
                triggerScreenShake(12, 3);
            }

            if (Math.random() > 0.45) {
                particles.push(new Particle(
                    this.x + Math.random() * this.width,
                    this.y + Math.random() * this.height,
                    (Math.random() - 0.5) * 3,
                    (Math.random() - 0.7) * 3 - 1,
                    Math.random() > 0.4 ? '#ff3d00' : '#ffff00',
                    Math.random() * 2.5 + 1.5,
                    Math.random() * 15 + 10,
                    false,
                    true
                ));
            }
        }

        // Hurt Stun handler
        if (this.hurtTimer > 0) {
            this.hurtTimer--;
            this.state = 'hurt';
            this.x += this.facing === 'right' ? -2.2 : 2.2;
            this.valtitude -= GRAVITY;
            this.x += this.vx;
            this.y += this.vy;
            this.applyGravityAndCollisions();
            return;
        }

        // GRAPPLE / THROW LOGIC
        if (!this.isGrappling && !this.isAttacking && !this.isSlamming && this.grounded) {
            for (let enemy of enemies) {
                if (enemy.state === 'stunned' && !enemy.isDead && Math.abs(this.y - enemy.y) < 40) {
                    if (Math.abs(this.x + this.width/2 - (enemy.x + enemy.width/2)) < 55) {
                        this.isGrappling = true;
                        this.grappleTarget = enemy;
                        this.grappleTimer = 180; // 3 seconds to hold
                        this.state = 'idle'; // visually grab
                        break;
                    }
                }
            }
        }

        if (this.isGrappling && this.grappleTarget && !this.grappleTarget.isDead) {
            this.vx = 0;
            this.vy = 0;
            this.state = 'idle'; 
            
            // Hold enemy in front
            this.grappleTarget.x = this.facing === 'right' ? this.x + this.width - 5 : this.x - this.grappleTarget.width + 5;
            this.grappleTarget.y = this.y;
            this.grappleTarget.altitude = 20; 
            this.grappleTarget.hurtTimer = 10; 
            this.grappleTarget.state = 'hurt';
            
            this.grappleTimer--;
            
            if (keys.j || this.grappleTimer <= 0) {
                this.isGrappling = false;
                if (keys.j) {
                    // Throw!
                    this.grappleTarget.vx = this.facing === 'right' ? 20 : -20;
                    this.grappleTarget.vy = 0;
                    this.grappleTarget.valtitude = 3;
                    this.grappleTarget.state = 'knockdown';
                    this.grappleTarget.hurtTimer = 80;
                    this.grappleTarget.takeDamage(40, this.x, true);
                    this.grappleTarget.isThrownProjectile = true; // Become a weapon!
                    
                    triggerScreenShake(15, 6);
                    this.isAttacking = true;
                    this.attackTimer = 15; 
                }
                this.grappleTarget = null;
            }
            return; // Skip other actions while grappling
        }

        // GADA SPIN SHIELD / PERFECT PARRY (`E` Key hold)
        if (keys.e && !this.isAttacking && !this.isSlamming && !this.isFlying && this.prana > 1) {
            this.isShielding = true;
            this.state = 'shield';
            this.vx = 0; 
            this.vy *= 0.85; 
            
            if (!this.wasShielding) {
                this.parryWindow = 15; // 15 frames of perfect parry window!
                this.wasShielding = true;
                
                // Visual indicator for parry window start
                for(let i=0; i<10; i++) {
                    particles.push(new Particle(this.x+this.width/2, this.y+this.height/2, (Math.random()-0.5)*5, (Math.random()-0.5)*5, '#00e5ff', 3, 15));
                }
            }
            if (this.parryWindow > 0) this.parryWindow--;

            this.prana -= 0.15; 
            this.shieldAngle += 0.35; 

            if (Math.random() > 0.4) {
                const shieldX = this.x + this.width/2 + (this.facing === 'right' ? 24 : -24);
                particles.push(new Particle(
                    shieldX,
                    this.y - this.altitude + Math.random() * this.height,
                    (this.facing === 'right' ? 1 : -1) * (Math.random() * 3 + 1),
                    (Math.random() - 0.5) * 4,
                    this.parryWindow > 0 ? '#00e5ff' : '#ffd700', // Blue if perfect parry window is active!
                    Math.random() * 2.5 + 1,
                    Math.random() * 10 + 10
                ));
            }
        } else {
            this.isShielding = false;
            this.wasShielding = false;
            this.parryWindow = 0;

            // WIND LEVITATION FLIGHT REMOVED
            this.isFlying = false;
            this.isGliding = false;
        }

        // 2.5D ARENA MOVEMENT
        const isSprinting = keys.sprint && !this.isAttacking && !this.isSlamming && this.grounded;
        const activeSpeed = this.isGiant ? this.speed * 0.8 : (isSprinting ? this.speed * 1.7 : this.speed);
        const activeJumpForce = this.isGiant ? this.jumpForce * 1.15 : this.jumpForce;

        if (!this.isFlying && !this.isDashing) {
            // Horizontal (X)
            if (keys.a && !this.isSlamming) {
                this.vx = -activeSpeed;
                this.facing = 'left';
            } else if (keys.d && !this.isSlamming) {
                this.vx = activeSpeed;
                this.facing = 'right';
            } else {
                this.vx *= FRICTION;
                if (Math.abs(this.vx) < 0.2) this.vx = 0;
            }

            // Depth (Z/Y)
            this.vy *= FRICTION;
            if (Math.abs(this.vy) < 0.2) this.vy = 0;

            if (this.grounded && !this.isSlamming) {
                if (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5) {
                    this.state = isSprinting ? 'sprint' : 'run';
                } else {
                    this.state = 'idle';
                }
            }

            // JUMPING (Space)
            if (keys.space && this.grounded && !this.isAttacking && !this.isSlamming) {
                this.valtitude = activeJumpForce;
                this.grounded = false;
                this.state = 'jump';
            }
        }

        // DASH EVADE (`L` Key)
        if (keys.l && !this.isDashing && !this.isAttacking && !this.isSlamming && !this.isShielding && this.dashCooldown === 0) {
            this.isDashing = true;
            this.dashTimer = 14; 
            this.dashCooldown = 45; 
            this.state = 'dash';
            this.invulnerable = true;
            this.invulnerableTimer = 14; 
            
            for (let i = 0; i < 5; i++) {
                particles.push(new Particle(this.x + this.width/2, this.y + this.height, (Math.random() - 0.5) * 4, -Math.random() * 2, '#a1887f', Math.random() * 4 + 2, Math.random() * 10 + 5));
            }
        }

        if (this.isDashing) {
            this.state = 'dash';
            this.dashTimer--;
            this.vy = 0; 
            this.valtitude = 0;
            this.vx = this.facing === 'right' ? 14 : -14; 

            if (this.dashTimer % 2 === 0) {
                particles.push(new Particle(this.x + this.width/2, this.y + this.height/2, 0, 0, '#ffcc00', 3, 8));
            }

            if (this.dashTimer <= 0) {
                this.isDashing = false;
            }
        }

        // PARRY / BLOCK (`B` Key)
        if (keys.b && !this.isAttacking && !this.isFlying && !this.isSlamming && !this.isShielding && this.grounded) {
            this.isBlocking = true;
            this.state = 'block';
            this.vx = 0;
            if (this.blockTimer === undefined) this.blockTimer = 0;
            this.blockTimer++;
        } else {
            this.isBlocking = false;
            this.blockTimer = 0;
        }

        // UPGRADED SNAPPY SWORD SWING (`J` Key) OR DASH-ATTACK
        if (keys.j && !this.isAttacking && !this.isFlying && !this.isSlamming && !this.isShielding && !this.isBlocking && this.attackCooldown === 0) {
            this.isAttacking = true;
            
            if (isSprinting) {
                this.comboCount = 4; // Special index for Dash Attack
                this.attackDuration = 22;
                this.attackTimer = 22;
                this.attackCooldown = 35;
                this.vx = this.facing === 'right' ? 8 : -8; // Lunge forward
            } else {
                this.comboCount++;
                if (this.comboCount > 3 || this.comboCount === 4) this.comboCount = 1;
                
                this.attackDuration = this.comboCount === 3 ? 32 : 24; // 3rd hit is slower/heavier
                this.attackTimer = this.attackDuration; 
                this.attackCooldown = this.comboCount === 3 ? (this.isRudraMode ? 28 : 40) : (this.isRudraMode ? 14 : 20);
                // Allow movement while attacking
            }
            
            this.comboResetTimer = 60; // 1 second to continue combo
            this.state = 'attack';
            
            triggerScreenShake(this.isRudraMode ? 14 : (this.comboCount >= 3 ? 12 : 7), this.isRudraMode ? 5 : (this.comboCount >= 3 ? 4 : 2));
        }

        if (this.isAttacking) {
            this.state = 'attack';
            this.attackTimer--;

            // SPARK FLAME EMBERS (God of War 2D style!) - active strike coordinates
            const activeStart = (this.comboCount >= 3) ? 8 : 5;
            const activeEnd = (this.comboCount >= 3) ? 24 : 18;

            if (this.attackTimer > activeStart && this.attackTimer < activeEnd) {
                const sweepProgress = (activeEnd - this.attackTimer) / (activeEnd - activeStart); 
                let angle;
                if (this.comboCount === 2) {
                    angle = this.facing === 'right' ? (Math.PI/2 - sweepProgress * Math.PI) : (Math.PI/2 + sweepProgress * Math.PI);
                } else if (this.comboCount === 3) {
                    angle = this.facing === 'right' ? (-Math.PI/2 + sweepProgress * Math.PI) : (Math.PI*1.5 - sweepProgress * Math.PI);
                } else if (this.comboCount === 4) {
                    angle = this.facing === 'right' ? (0) : (Math.PI); // Straight lunge
                } else {
                    angle = this.facing === 'right' ? (-Math.PI/3.5 + sweepProgress * Math.PI/1.5) : (Math.PI + Math.PI/3.5 - sweepProgress * Math.PI/1.5);
                }
                
                const sweepX = this.x + this.width/2 + Math.cos(angle) * 62;
                const sweepY = this.y + this.height/2 + Math.sin(angle) * 62;

                for (let i = 0; i < (this.isRudraMode ? 4 : 2); i++) {
                    particles.push(new Particle(
                        sweepX,
                        sweepY,
                        (Math.random() - 0.5) * 3,
                        (Math.random() - 0.6) * 3 - 1,
                        this.isRudraMode ? '#ff1744' : '#ffd700',
                        Math.random() * 3 + 1.5,
                        Math.random() * 14 + 10,
                        false,
                        this.isRudraMode 
                    ));
                }
            }

            if (this.attackTimer <= 0) {
                this.isAttacking = false;
            }
        }

        // GADA EARTH SLAM (`Q` Key)
        if (keys.q && !this.isSlamming && !this.isAttacking && !this.isFlying && !this.isShielding && this.slamCooldown === 0 && this.grounded) {
            this.isSlamming = true;
            this.slamTimer = 35; 
            this.slamCooldown = 75; 
            this.state = 'slam';
            this.vx = 0; 
        }

        if (this.isSlamming) {
            this.state = 'slam';
            this.slamTimer--;

            if (this.slamTimer === 20) {
                triggerScreenShake(this.isRudraMode ? 28 : 20, this.isRudraMode ? 12 : 7.5); 
                
                const waveSpeed = this.isRudraMode ? 10.5 : 8.5; 
                const waveY = this.y + this.height - 30;
                let waveDmg = this.isRudraMode ? 70 : 35; 
                waveDmg = Math.floor(waveDmg * Math.pow(1.25, this.strengthLevel - 1));
                const waveColor = this.isRudraMode ? '#ff3d00' : '#ffd700'; 

                shockwaves.push(new Shockwave(this.x + this.width, waveY, waveSpeed, waveDmg, waveColor));
                shockwaves.push(new Shockwave(this.x - 40, waveY, -waveSpeed, waveDmg, waveColor));

                for (let i = 0; i < (this.isRudraMode ? 25 : 15); i++) {
                    particles.push(new Particle(
                        this.x + this.width/2 + (this.facing === 'right' ? 30 : -30),
                        this.y + this.height - 5,
                        (Math.random() - 0.5) * 12,
                        -Math.random() * 10 - 4,
                        waveColor,
                        Math.random() * 4.5 + 2.5,
                        Math.random() * 30 + 15,
                        false,
                        this.isRudraMode
                    ));
                }
            }

            if (this.slamTimer <= 0) {
                this.isSlamming = false;
            }
        }

        // PRANA CHAKRA PROJECTILE (`U` Key)
        if (keys.u && !this.isAttacking && !this.isSlamming && !this.isShielding && this.chakraCooldown === 0 && this.prana >= 10) {
            this.prana -= 10;
            this.chakraCooldown = 25;
            
            const projectileSpeed = this.facing === 'right' ? 12.5 : -12.5;
            const launchX = this.facing === 'right' ? this.x + this.width + 5 : this.x - 25;
            const launchY = this.y + 24;
            let chakraDmg = this.isRudraMode ? 50 : 25; 
            chakraDmg = Math.floor(chakraDmg * Math.pow(1.25, this.strengthLevel - 1));
            const chakraColor = this.isRudraMode ? '#ff3d00' : '#ffd700';

            projectiles.push(new Projectile(launchX, launchY, projectileSpeed, chakraColor, chakraDmg, true));
            triggerScreenShake(6, 2);
        }

        // CURVED BLADE PROJECTILE (`I` Key)
        if (keys.i && !this.isAttacking && !this.isSlamming && !this.isShielding && this.chakraCooldown === 0 && this.prana >= 15) {
            this.prana -= 15;
            this.chakraCooldown = 30;
            
            const projectileSpeed = this.facing === 'right' ? 14.5 : -14.5;
            const launchX = this.facing === 'right' ? this.x + this.width + 5 : this.x - 25;
            const launchY = this.y + 24;
            let bladeDmg = this.isRudraMode ? 60 : 30; 
            bladeDmg = Math.floor(bladeDmg * Math.pow(1.25, this.strengthLevel - 1));
            const bladeColor = '#00e5ff'; // Cyan colored energy blade

            const bladeProj = new Projectile(launchX, launchY, projectileSpeed, bladeColor, bladeDmg, true);
            bladeProj.isBlade = true;
            bladeProj.width = 30;
            bladeProj.height = 30;
            projectiles.push(bladeProj);
            triggerScreenShake(8, 2);
            
            this.state = 'attack';
            this.attackTimer = 15;
            this.isAttacking = true;
        }

        // ULTIMATE ABILITY (`R` Key)
        if (keys.r && this.rage >= this.maxRage && !this.isUltimate && !this.isAttacking && !this.isSlamming) {
            this.rage = 0;
            this.isUltimate = true;
            this.ultimateTimer = 180; // 3 seconds freeze/execution
            this.state = 'attack';
            this.vx = 0;
            this.vy = 0;
            hitstopFrames = 30; // Initial massive cinematic freeze
            triggerScreenShake(30, 20);
            floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 40, "WRATH OF THE GODS!", '#ff1744', 36));
        }
        
        if (this.isUltimate) {
            this.ultimateTimer--;
            this.state = 'attack';
            this.vx = 0;
            this.valtitude = 0;
            
            if (this.ultimateTimer % 15 === 0 && typeof enemies !== 'undefined') {
                triggerScreenShake(25, 8);
                // Strike every enemy on screen with massive lightning bolts!
                enemies.forEach(enemy => {
                    if (!enemy.isDead && enemy.x > camera.x && enemy.x < camera.x + canvas.width) {
                        enemy.takeDamage(this.isRudraMode ? 100 : 50, this.x + this.width/2, true);
                        // Giant lightning strike particles
                        for (let p = 0; p < 20; p++) {
                            particles.push(new Particle(enemy.x + enemy.width/2 + (Math.random()-0.5)*30, enemy.y - 200 + Math.random()*200, 0, Math.random()*15 + 5, '#ffea00', 4, 15, false, true));
                        }
                    }
                });
            }
            if (this.ultimateTimer <= 0) {
                this.isUltimate = false;
            }
            return; // Skip normal physics/actions while casting Ultimate
        }

        // Physics implementation
        if (!this.isFlying) {
            // Apply wind glide slow falling if gliding!
            if (this.isGliding && this.valtitude < 0) {
                this.valtitude = Math.max(this.valtitude, -1.6); // cap fall speed to -1.6
                
                // Spawn glide clouds
                if (Math.random() < 0.25) {
                    particles.push(new Particle(
                        this.x + this.width/2,
                        this.y - this.altitude + this.height - 2,
                        (Math.random() - 0.5) * 2,
                        Math.random() * 0.8 + 0.2,
                        'rgba(255,255,255,0.4)',
                        Math.random() * 5 + 3,
                        Math.random() * 15 + 10
                    ));
                }
            }
        }
        
        // Ground Slam physics execution
        if (this.isSlamming && !this.grounded) {
            this.valtitude -= GRAVITY * 4.5; 
        } else if (!this.isFlying && !this.isDashing) {
            if (!this.grounded) {
                this.valtitude -= GRAVITY;
            }
        }

        this.x += this.vx;
        this.y += this.vy;

        if (this.x < 0) this.x = 0;
        if (this.x > camera.viewportMaxX - this.width) this.x = camera.viewportMaxX - this.width;

        // Giant Mode Prana consumption and toggle logic
        if (this.isGiant) {
            this.prana -= 0.02; // Consumes ~1.2 Prana/sec at 60fps
            if (this.prana <= 0) {
                this.prana = 0;
                this.toggleGiant(); // Revert back to normal
            }
        }

        const wasGrounded = this.wasGroundedLastFrame;
        this.applyGravityAndCollisions();

        // Stomp detection when landing as giant
        if (this.grounded && !wasGrounded && this.isGiant) {
            triggerScreenShake(24, 7);
            
            // Spawn two shockwaves flowing left and right
            shockwaves.push(new Shockwave(
                this.x + this.width/2 - 40,
                this.y + this.height - 30,
                -6.5,
                30,
                '#ff3d00'
            ));
            shockwaves.push(new Shockwave(
                this.x + this.width/2,
                this.y + this.height - 30,
                6.5,
                30,
                '#ff3d00'
            ));

            for (let i = 0; i < 22; i++) {
                particles.push(new Particle(
                    this.x + this.width/2 + (Math.random() - 0.5) * 100,
                    this.y + this.height,
                    (Math.random() - 0.5) * 8,
                    -Math.random() * 6 - 2,
                    '#8a6d5c',
                    Math.random() * 6 + 3,
                    Math.random() * 25 + 15
                ));
            }
        }
        this.wasGroundedLastFrame = this.grounded;

        // Increment tail animation sway
        this.tailAngle += this.isRudraMode ? 0.16 : 0.08;

        // Spawn glowing golden particles when at max Prana
        if (this.prana === this.maxPrana && !this.isRudraMode && Math.random() < 0.08) {
            particles.push(new Particle(
                this.x + Math.random() * this.width,
                this.y + Math.random() * this.height,
                (Math.random() - 0.5) * 1.2,
                -Math.random() * 1.5 - 0.5,
                '#ffd700',
                Math.random() * 2 + 1,
                Math.random() * 15 + 10
            ));
        }

        playerStateDisplay.innerText = `STATE: ${this.isRudraMode ? "RUDRA AWAKENED" : this.state.toUpperCase()}`;
    }

    applyGravityAndCollisions() {
        if (!this.grounded) {
            this.altitude += this.valtitude;
            if (this.altitude <= 0) {
                this.altitude = 0;
                this.valtitude = 0;
                this.grounded = true;
                this.hasDoubleJumped = false;
            }
        } else {
            this.valtitude = 0;
        }

        // Depth Level Boundaries (Lane)
        const currentLevelMinY = 260;
        const currentLevelMaxY = 530;
        if (this.y < currentLevelMinY) this.y = currentLevelMinY;
        if (this.y > currentLevelMaxY) this.y = currentLevelMaxY;
    }

    takeDamage(amount, sourceX) {
        if (this.invulnerable || this.hp <= 0 || this.isShielding) return;
        
        let finalAmount = amount;
        if (this.isGiant) {
            finalAmount = Math.floor(amount * 0.5); // 50% damage reduction when giant!
        }
        
        this.hp -= finalAmount;
        this.rage += Math.floor(finalAmount * 0.5);
        if (this.rage > this.maxRage) this.rage = this.maxRage;
        
        floatingTexts.push(new FloatingText(this.x + this.width/2, this.y, `-${finalAmount}`, '#d50000', 22));
        if (this.hp < 0) this.hp = 0;

        this.hurtTimer = 16;
        this.invulnerable = true;
        this.invulnerableTimer = 65;

        // Knockback physics
        this.vy = -3.2;
        this.facing = this.x < sourceX ? 'right' : 'left';

        triggerScreenShake(20, 8);
        hitstopFrames = 6; 

        // Spawn bright golden/orange sparks
        for (let i = 0; i < 20; i++) {
            particles.push(new Particle(
                this.x + this.width/2,
                this.y + this.height/2,
                (Math.random() - 0.5) * 8,
                (Math.random() - 0.7) * 8 - 2,
                Math.random() > 0.5 ? '#ff6f00' : '#ffd700',
                Math.random() * 4 + 2,
                Math.random() * 20 + 20
            ));
        }

        if (this.hp <= 0) {
            overlayTitle.innerText = "SADHGATI";
            screenOverlay.classList.remove('hidden');
        }
    }

    toggleGiant() {
        if (this.isFlying || this.isDashing || this.isSlamming) return;
        
        if (!this.isGiant) {
            // Grow to Giant
            const pranaCost = 10; // Toggling costs 10 prana initially
            if (this.prana >= pranaCost) {
                this.prana -= pranaCost;
                this.isGiant = true;
                this.y -= 40; // adjust height upward so we don't clip
                this.width = 70;
                this.height = 110;
                
                // Spawn epic growth smoke/fire particles!
                for (let i = 0; i < 25; i++) {
                    particles.push(new Particle(
                        this.x + this.width/2,
                        this.y + this.height/2,
                        (Math.random() - 0.5) * 6,
                        (Math.random() - 0.5) * 6,
                        '#ff6f00',
                        Math.random() * 5 + 3,
                        Math.random() * 20 + 15
                    ));
                }
                floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 15, "GIANT MODE!", "#ff6f00", 22));
                triggerScreenShake(15, 6);
            } else {
                floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 10, "Need 10 Stamina!", "#00e5ff", 18));
            }
        } else {
            // Shrink to normal
            this.isGiant = false;
            this.width = 44;
            this.height = 70;
            
            // Spawn shrink sparkles
            for (let i = 0; i < 15; i++) {
                particles.push(new Particle(
                    this.x + this.width/2,
                    this.y + this.height/2,
                    (Math.random() - 0.5) * 4,
                    (Math.random() - 0.5) * 4,
                    '#ffd700',
                    Math.random() * 3 + 1.5,
                    Math.random() * 15 + 10
                ));
            }
            floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 10, "Normal Size", "#ffd700", 18));
        }
    }

    draw(ctx, camX) {
        ctx.save();

        if (this.invulnerable && Math.floor(Date.now() / 45) % 2 === 0) {
            ctx.globalAlpha = 0.25;
        }

        const drawX = this.x - camX;
        const drawY = this.y - this.altitude;

        // Idle Breathing Animation
        if (this.state === 'idle' || this.state === 'block') {
            const breathScale = 1 + Math.sin(Date.now() / 300) * 0.025;
            ctx.translate(drawX + this.width/2, drawY + this.height);
            ctx.scale(1, breathScale);
            ctx.translate(-(drawX + this.width/2), -(drawY + this.height));
        }

        if (this.facing === 'left') {
            ctx.translate(drawX + this.width/2, 0);
            ctx.scale(-1, 1);
            ctx.translate(-(drawX + this.width/2), 0);
        }

        // Giant scale transformation!
        if (this.isGiant) {
            ctx.translate(drawX + this.width/2, drawY + this.height);
            ctx.scale(1.6, 1.6);
            ctx.translate(-(drawX + (this.width / 1.6)/2), -(drawY + (this.height / 1.6)));
        }

        // Draw dynamic glowing golden aura if at max Prana!
        if (this.prana === this.maxPrana && !this.isRudraMode) {
            ctx.restore();
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 215, 0, 0.4)';
            ctx.lineWidth = 3;
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ffd700';
            ctx.strokeRect(this.x - camX - 2, this.y - 2, this.width + 4, this.height + 4);
            ctx.restore();
            ctx.save();
            if (this.facing === 'left') {
                ctx.translate(drawX + this.width/2, 0);
                ctx.scale(-1, 1);
                ctx.translate(-(drawX + this.width/2), 0);
            }
        }

        // Draw dynamic fiery glow around Hanuman in Rudra Mode!
        if (this.isRudraMode) {
            ctx.restore();
            ctx.save();
            ctx.strokeStyle = '#ff3d00';
            ctx.lineWidth = 4;
            ctx.shadowBlur = 18;
            ctx.shadowColor = '#ff3d00';
            ctx.strokeRect(this.x - camX - 3, this.y - 3, this.width + 6, this.height + 6);
            ctx.restore();
            ctx.save();
            if (this.facing === 'left') {
                ctx.translate(drawX + this.width/2, 0);
                ctx.scale(-1, 1);
                ctx.translate(-(drawX + this.width/2), 0);
            }
        }

        // KINEMATICS COMPUTATION (2-Segment Limbs)
        const isRunning = Math.abs(this.vx) > 0.5 && this.grounded && !this.isSlamming;
        const walkCycle = isRunning ? (Date.now() / 150) % (Math.PI * 2) : 0;
        
        let lThighRot = 0, lCalfRot = 0;
        let rThighRot = 0, rCalfRot = 0;
        let lUpperArmRot = 0, lLowerArmRot = 0;
        let rUpperArmRot = 0, rLowerArmRot = 0;
        
        if (this.state === 'idle') {
            const breath = Math.sin(Date.now() / 300) * 0.15;
            lUpperArmRot = 0.1 + breath;
            rUpperArmRot = -0.1 - breath;
        } else if (this.state === 'block') {
            lUpperArmRot = -1.2; lLowerArmRot = -0.5; // Arms up guarding
            rUpperArmRot = -1.2; rLowerArmRot = -0.5;
            lThighRot = 0.2; rThighRot = -0.2; lCalfRot = 0.1; rCalfRot = 0.1; // Braced stance
        } else if (isRunning || this.state === 'sprint') {
            const spd = this.state === 'sprint' ? 1.5 : 1;
            lThighRot = -Math.sin(walkCycle * spd) * 0.8;
            lCalfRot = Math.max(0, Math.sin(walkCycle * spd - Math.PI/2) * 1.2);
            rThighRot = Math.sin(walkCycle * spd) * 0.8;
            rCalfRot = Math.max(0, -Math.sin(walkCycle * spd - Math.PI/2) * 1.2);
            
            lUpperArmRot = Math.sin(walkCycle * spd) * 0.9;
            lLowerArmRot = Math.max(-0.5, -Math.sin(walkCycle * spd) * 0.5);
            rUpperArmRot = -Math.sin(walkCycle * spd) * 0.9;
            rLowerArmRot = Math.max(-0.5, Math.sin(walkCycle * spd) * 0.5);
        }

        if (this.state === 'jump' || (!this.grounded && this.vy < 0 && !this.isFlying)) {
            lThighRot = -0.6; lCalfRot = 0.4; 
            rThighRot = 0.2; rCalfRot = 0.1;
            lUpperArmRot = -0.8; lLowerArmRot = -0.4; 
            rUpperArmRot = 0.4; rLowerArmRot = 0;
        } else if (this.state === 'flight' || this.state === 'dash' || this.isGliding || (!this.grounded && this.vy >= 0)) {
            lThighRot = 0.4; lCalfRot = 0.2;
            rThighRot = 0.5; rCalfRot = 0.2;
            lUpperArmRot = -1.5; lLowerArmRot = 0;
            rUpperArmRot = -1.2; rLowerArmRot = 0; 
        } else if (this.state === 'slam') {
            lThighRot = -0.8; lCalfRot = 1.0; 
            rThighRot = 0.8; rCalfRot = 0.2; 
            lUpperArmRot = 0; lLowerArmRot = 0; 
            rUpperArmRot = 0; rLowerArmRot = 0;
        }

        const armorColor = this.isRudraMode ? '#ff8a65' : '#b0bec5'; // Astral Fury = Fiery, Normal = Silver/Steel
        const goldAccent = this.isRudraMode ? '#ff3d00' : '#ffb300';
        const skinColor = this.isRudraMode ? '#e57373' : '#8d6e63';
        const clothColor = this.isRudraMode ? '#b71c1c' : '#1565c0'; // Red vs Royal Blue

        const hipX = drawX + 22;
        const hipY = drawY + 45 + (isRunning ? Math.abs(Math.sin(walkCycle*2))*3 : 0);
        const shoulderX = hipX;
        const shoulderY = hipY - 22;

        const drawBodyPart = (ctx, x, y, w, h, r) => {
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
            ctx.fill();
        };

        // DYNAMIC CAPE (Angavastram)
        ctx.save();
        ctx.strokeStyle = clothColor;
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shoulderX - 4, shoulderY);
        
        let capeSway = isRunning ? Math.sin(Date.now() / 80) * 8 : Math.sin(Date.now() / 300) * 3;
        let capeTrailX = -25;
        let capeTrailY = 25;
        
        if (!this.grounded) {
            capeTrailY = -15; // Flows up when falling/jumping
            if (this.isFlying || this.state === 'dash') capeTrailX = -45; // Flows straight back
        } else if (isRunning || this.state === 'sprint') {
            capeTrailX = this.state === 'sprint' ? -45 : -35; 
        }

        ctx.quadraticCurveTo(shoulderX + capeTrailX/2, shoulderY + capeTrailY/2 + capeSway, shoulderX + capeTrailX, shoulderY + capeTrailY + capeSway);
        ctx.stroke();
        ctx.restore();
        
        // BACK LEG (Right Leg)
        ctx.save();
        ctx.translate(hipX, hipY);
        ctx.rotate(rThighRot);
        ctx.fillStyle = armorColor;
        drawBodyPart(ctx, -4.5, 0, 9, 14, 3); // Thigh armor
        ctx.translate(0, 12);
        ctx.rotate(rCalfRot);
        ctx.fillStyle = skinColor;
        drawBodyPart(ctx, -3.5, 0, 7, 14, 2); // Calf
        ctx.fillStyle = goldAccent; ctx.fillRect(-4, 9, 8, 3); // Greaves/Boots
        ctx.restore();

        // BACK ARM (Right Arm)
        if (this.state !== 'attack' && !this.isShielding) {
            ctx.save();
            ctx.translate(shoulderX, shoulderY);
            ctx.rotate(rUpperArmRot);
            ctx.fillStyle = armorColor;
            drawBodyPart(ctx, -3.5, 0, 7, 12, 2); // Upper arm
            ctx.translate(0, 11);
            ctx.rotate(rLowerArmRot);
            ctx.fillStyle = skinColor;
            drawBodyPart(ctx, -3, 0, 6, 12, 2); // Forearm
            ctx.fillStyle = goldAccent; ctx.fillRect(-3.5, 8, 7, 4); // Bracer
            ctx.restore();
        }

        // TORSO (Kavach / Armor)
        ctx.save();
        ctx.translate(hipX, hipY);
        ctx.fillStyle = armorColor;
        ctx.beginPath();
        ctx.moveTo(-10, -26); // shoulder L
        ctx.lineTo(10, -26);  // shoulder R
        ctx.lineTo(8, 2);    // hip R
        ctx.lineTo(-8, 2);   // hip L
        ctx.closePath();
        ctx.fill();

        // Armor Details
        ctx.fillStyle = goldAccent;
        ctx.fillRect(-6, -20, 12, 14); // Chest plate core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(0, -13, 3, 0, Math.PI*2); ctx.fill(); // Jewel

        // Belt/Waist Cloth
        ctx.fillStyle = clothColor;
        ctx.beginPath(); ctx.moveTo(-11, -2); ctx.lineTo(11, -2); ctx.lineTo(14, 12); ctx.lineTo(-14, 12); ctx.fill();
        ctx.fillStyle = goldAccent; ctx.fillRect(-11, -2, 22, 4); 
        ctx.restore();

        // HEAD & HELMET
        ctx.save();
        ctx.translate(shoulderX, shoulderY - 8);
        if (this.state === 'flight') ctx.rotate(0.3);
        
        ctx.fillStyle = skinColor;
        drawBodyPart(ctx, -7, -12, 14, 15, 6); // Human face
        
        // Helmet (Mukut)
        ctx.fillStyle = goldAccent;
        ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(-6, -22); ctx.lineTo(0, -26); ctx.lineTo(6, -22); ctx.lineTo(8, -10); ctx.fill();
        ctx.fillStyle = armorColor; ctx.fillRect(-9, -10, 18, 4); // Helmet rim
        
        // Glowing Eyes in Astral Fury
        if (this.isRudraMode) {
            ctx.fillStyle = '#ffea00';
            ctx.shadowBlur = 10; ctx.shadowColor = '#ffea00';
            ctx.fillRect(1, -6, 4, 2); 
        }
        ctx.restore();

        // FRONT LEG (Left Leg)
        ctx.save();
        ctx.translate(hipX, hipY);
        ctx.rotate(lThighRot);
        ctx.fillStyle = armorColor;
        drawBodyPart(ctx, -5, 0, 10, 15, 3); // Thigh armor
        ctx.translate(0, 13);
        ctx.rotate(lCalfRot);
        ctx.fillStyle = skinColor;
        drawBodyPart(ctx, -4, 0, 8, 14, 2); // Calf
        ctx.fillStyle = goldAccent; ctx.fillRect(-4.5, 9, 9, 4); // Greaves/Boots
        ctx.restore();

        // FRONT ARM (Left Arm)
        if (this.state !== 'attack' && !this.isShielding) {
            ctx.save();
            ctx.translate(shoulderX, shoulderY);
            ctx.rotate(lUpperArmRot);
            ctx.fillStyle = armorColor;
            drawBodyPart(ctx, -4, 0, 8, 13, 2); // Upper arm
            ctx.translate(0, 12);
            ctx.rotate(lLowerArmRot);
            ctx.fillStyle = skinColor;
            drawBodyPart(ctx, -3.5, 0, 7, 13, 2); // Forearm
            ctx.fillStyle = goldAccent; ctx.fillRect(-4, 9, 8, 4); // Bracer
            ctx.restore();
        }

        // SWORD PHYSICAL WEAPON SWING ANIMATION
        const windupStart = this.comboCount === 3 ? 24 : 18;
        const activeEnd = this.comboCount === 3 ? 8 : 6;
        const isWindup = (this.state === 'attack' && this.attackTimer >= windupStart);

        if (this.state === 'idle' || this.state === 'run' || this.state === 'sprint' || this.state === 'jump' || this.state === 'flight' || this.state === 'block' || isWindup) {
            // Sword resting or drawing back
            ctx.save();
            ctx.strokeStyle = '#e0e0e0'; // Steel blade
            ctx.lineWidth = 4;
            ctx.beginPath();
            if (this.state === 'block') {
                // Held defensively across the chest
                ctx.moveTo(drawX + 18, drawY + 30);
                ctx.lineTo(drawX - 2, drawY + 8);
            } else if (isWindup) {
                // Drawn back overhead
                if (this.comboCount === 4) { // Dash attack windup
                    ctx.moveTo(drawX + 16, drawY + 30);
                    ctx.lineTo(drawX - 25, drawY + 30);
                } else {
                    ctx.moveTo(drawX + 12, drawY + 18);
                    ctx.lineTo(drawX - 25, drawY + 35);
                }
            } else {
                // Resting backwards
                ctx.moveTo(drawX + 18, drawY + 28);
                ctx.lineTo(drawX - 10, drawY + 5);
            }
            ctx.stroke();

            // Sword Hilt/Guard
            ctx.fillStyle = goldAccent;
            ctx.fillRect((isWindup || this.state === 'block') ? drawX + 8 : drawX + 14, (isWindup || this.state === 'block') ? drawY + 14 : drawY + 24, 8, 8);
            ctx.restore();

        } else if (this.isAttacking && this.state === 'attack') {
            // Physical Sword Swing
            ctx.restore();
            ctx.save();
            
            let progress = 1;
            if (this.attackTimer >= activeEnd) {
                progress = 1 - (this.attackTimer - activeEnd) / (windupStart - activeEnd);
            }

            let rotationAngle = -Math.PI / 1.5 + progress * (Math.PI / 1.5 + Math.PI / 4);
            if (this.comboCount === 3) {
                rotationAngle = -Math.PI / 1.2 + progress * (Math.PI / 1.2 + Math.PI / 2.5);
            } else if (this.comboCount === 4) { // Dash attack thrust
                rotationAngle = -0.2 + progress * 0.4; // Thrust forward slightly tilted
            }

            const sX = this.facing === 'right' ? drawX + 22 : drawX + 22;
            const sY = drawY + 28;
            
            ctx.translate(sX, sY);
            if (this.facing === 'left') ctx.scale(-1, 1);
            ctx.rotate(rotationAngle);

            // Motion Blur Trail for Slash
            if (progress > 0.1 && progress < 0.9) {
                 ctx.fillStyle = this.isRudraMode ? 'rgba(255, 61, 0, 0.4)' : 'rgba(255, 255, 255, 0.4)';
                 ctx.beginPath();
                 ctx.moveTo(0, 0);
                 ctx.lineTo(45, -40);
                 ctx.lineTo(60, 0);
                 ctx.fill();
            }

            // Sword Blade
            ctx.fillStyle = '#e0e0e0';
            ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(55, -2); ctx.lineTo(60, 0); ctx.lineTo(55, 2); ctx.lineTo(8, 3); ctx.fill();
            
            // Sword Aura
            ctx.strokeStyle = this.isRudraMode ? '#ff3d00' : '#00e5ff';
            ctx.lineWidth = 2;
            ctx.shadowBlur = 15; ctx.shadowColor = ctx.strokeStyle;
            ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(60, 0); ctx.stroke();

            // Sword Hilt
            ctx.shadowBlur = 0;
            ctx.fillStyle = goldAccent;
            ctx.fillRect(4, -5, 6, 10); // Crossguard
            ctx.fillRect(0, -2, 6, 4); // Handle

            ctx.restore();
            ctx.save();
            if (this.facing === 'left') {
                ctx.translate(drawX + this.width/2, 0);
                ctx.scale(-1, 1);
                ctx.translate(-(drawX + this.width/2), 0);
            }
        }

        // 8. SWORD EARTH SLAM ANIMATION STAGE
        if (this.isSlamming && this.state === 'slam' && this.slamTimer > 20) {
            ctx.save();
            ctx.fillStyle = '#e0e0e0';
            ctx.beginPath(); ctx.moveTo(drawX + 18, drawY + 10); ctx.lineTo(drawX + 22, drawY + 10); ctx.lineTo(drawX + 20, drawY + 45); ctx.fill(); // Plunged sword
            
            ctx.fillStyle = goldAccent;
            ctx.fillRect(drawX + 14, drawY + 8, 12, 4); // Guard
            
            ctx.fillStyle = this.isRudraMode ? '#ff1744' : '#00e5ff';
            ctx.shadowBlur = 20; ctx.shadowColor = ctx.fillStyle;
            ctx.beginPath(); ctx.arc(drawX + 20, drawY + 40, 10, 0, Math.PI*2); ctx.fill(); // Ground impact glow
            ctx.restore();
        }

        // 9. SWORD SPIN SHIELD RENDER
        if (this.isShielding && this.state === 'shield') {
            ctx.restore();
            ctx.save();
            
            const shieldX = this.x + this.width/2 + (this.facing === 'right' ? 24 : -24) - camX;
            const shieldY = this.y + this.height/2;
            
            ctx.translate(shieldX, shieldY);
            ctx.rotate(this.shieldAngle);

            const shieldColor = this.isRudraMode ? '#ff3d00' : '#00e5ff';

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.lineWidth = 10;
            ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();

            ctx.strokeStyle = shieldColor;
            ctx.lineWidth = 3.5;
            ctx.shadowBlur = 15; ctx.shadowColor = shieldColor;
            ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();

            // Spinning blades
            ctx.fillStyle = '#e0e0e0';
            for (let i = 0; i < 4; i++) {
                ctx.rotate(Math.PI / 2);
                ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(38, 0); ctx.lineTo(0, 3); ctx.fill();
            }

            ctx.restore();
            ctx.save();
            if (this.facing === 'left') {
                ctx.translate(drawX + this.width/2, 0);
                ctx.scale(-1, 1);
                ctx.translate(-(drawX + this.width/2), 0);
            }
        }

        // 10. WIND SPIRAL HALO DURING FLIGHT
        if (this.isFlying && this.state === 'flight') {
            ctx.restore();
            ctx.save();
            ctx.strokeStyle = this.isRudraMode ? 'rgba(255, 61, 0, 0.4)' : 'rgba(255, 215, 0, 0.25)';
            ctx.lineWidth = 3.5;
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.isRudraMode ? '#ff3d00' : '#ffd700';
            ctx.beginPath();
            ctx.arc(this.x + this.width/2 - camX, this.y + this.height/2 + Math.sin(Date.now()/100) * 15, 45, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            ctx.save();
            if (this.facing === 'left') {
                ctx.translate(drawX + this.width/2, 0);
                ctx.scale(-1, 1);
                ctx.translate(-(drawX + this.width/2), 0);
            }
        }

        ctx.restore();
    }
}

// -------------------------------------------------------------
// KARMA ORB CLASS
// -------------------------------------------------------------
class KarmaOrb {
    constructor(x, y) {
        this.x = x + (Math.random() - 0.5) * 20;
        this.y = y + (Math.random() - 0.5) * 20;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = Math.random() * -6 - 2;
        this.radius = 4;
        this.collected = false;
        this.timer = 0;
    }
    update(player) {
        this.timer++;
        
        this.vy += 0.4; // Gravity
        this.x += this.vx;
        this.y += this.vy;
        
        // Basic floor collision at y=470
        if (this.y > 470) { 
            this.y = 470; 
            this.vy *= -0.5; 
            this.vx *= 0.8; 
        }

        // Magnetic collection
        const dx = (player.x + player.width/2) - this.x;
        const dy = (player.y + player.height/2) - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 120 && this.timer > 30) {
            this.x += dx * 0.12;
            this.y += dy * 0.12;
        }

        // Collect
        if (dist < 30 && !this.collected && this.timer > 10) {
            this.collected = true;
            player.karma += 5; // 5 Karma per orb
            for(let i=0; i<4; i++) {
                particles.push(new Particle(this.x, this.y, (Math.random()-0.5)*4, (Math.random()-0.5)*4, '#00e5ff', 2, 10));
            }
        }
    }
    draw(ctx, camX) {
        ctx.save();
        ctx.fillStyle = '#00e5ff'; 
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#00e5ff';
        ctx.beginPath();
        ctx.arc(this.x - camX, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(this.x - camX, this.y, this.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// -------------------------------------------------------------
// HEALTH ORB CLASS
// -------------------------------------------------------------
class HealthOrb {
    constructor(x, y) {
        this.x = x + (Math.random() - 0.5) * 20;
        this.y = y + (Math.random() - 0.5) * 20;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = Math.random() * -6 - 2;
        this.radius = 5;
        this.collected = false;
        this.timer = 0;
    }
    update(player) {
        this.timer++;
        
        this.vy += 0.4; // Gravity
        this.x += this.vx;
        this.y += this.vy;
        
        // Basic floor collision at y=470
        if (this.y > 470) { 
            this.y = 470; 
            this.vy *= -0.5; 
            this.vx *= 0.8; 
        }

        // Magnetic collection
        const dx = (player.x + player.width/2) - this.x;
        const dy = (player.y + player.height/2) - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 100 && this.timer > 30) {
            this.x += dx * 0.12;
            this.y += dy * 0.12;
        }

        // Collect
        if (dist < 30 && !this.collected && this.timer > 10) {
            this.collected = true;
            player.hp += 20; 
            if (player.hp > player.maxHp) player.hp = player.maxHp;
            floatingTexts.push(new FloatingText(this.x, this.y - 20, "+20 HP", '#00e676', 22));
            for(let i=0; i<8; i++) {
                particles.push(new Particle(this.x, this.y, (Math.random()-0.5)*4, (Math.random()-0.5)*4, '#00e676', 2.5, 15));
            }
        }
    }
    draw(ctx, camX) {
        ctx.save();
        ctx.fillStyle = '#00e676'; 
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#00e676';
        ctx.beginPath();
        ctx.arc(this.x - camX, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(this.x - camX, this.y, this.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// -------------------------------------------------------------
// ENEMY CLASS (Asuras and Lankini Gate Guardian)
// -------------------------------------------------------------
class Enemy {
    constructor(x, y, patrolLeft, patrolRight, role = 'foot_soldier') {
        this.x = x;
        this.y = y;
        this.role = role; 

        if (this.role === 'boss') {
            this.width = 54;
            this.height = 92;
            this.vx = 1.8;
            this.maxHp = typeof currentLevel !== 'undefined' ? (currentLevel === 6 ? 600 : (currentLevel === 5 ? 400 : 250)) : 250;
            this.hp = this.maxHp;
            this.shootCooldown = 110;
            this.phase2 = false;
        } else if (this.role === 'archer') {
            this.width = 38;
            this.height = 42;
            this.vx = 2.5;
            this.maxHp = 30;
            this.hp = 30;
            this.shootCooldown = 0;
            this.startY = y;
            this.flightAngle = Math.random() * Math.PI * 2;
        } else if (this.role === 'assassin') {
            this.width = 40;
            this.height = 65;
            this.vx = 2.8;
            this.maxHp = 60;
            this.hp = 60;
            this.shootCooldown = 60;
            this.evadeCooldown = 0;
        } else if (this.role === 'brute') {
            this.width = 48;
            this.height = 80;
            this.vx = 1.0;
            this.maxHp = 150;
            this.hp = 150;
            this.shootCooldown = 0;
        } else if (this.role === 'shielded') {
            this.width = 50;
            this.height = 75;
            this.vx = 0.8;
            this.maxHp = 200;
            this.hp = 200;
            this.shootCooldown = 0;
            this.isBlocking = false;
        } else if (this.role === 'caster') {
            this.width = 35;
            this.height = 55;
            this.vx = 1.2;
            this.maxHp = 40;
            this.hp = 40;
            this.shootCooldown = 40;
            this.hoverHeight = 120;
        } else {
            this.width = 38;
            this.height = 62;
            this.vx = 1.4;
            this.maxHp = 50;
            this.hp = 50;
            this.shootCooldown = 0;
        }

        this.vy = 0; // Depth velocity
        this.altitude = 0; // Height off floor
        this.valtitude = 0; // Vertical jump/fall velocity
        this.patrolLeft = patrolLeft;
        this.patrolRight = patrolRight;
        this.facing = 'right';
        this.hurtTimer = 0;
        this.isDead = false;
        this.grounded = false;
    }

    update(player) {
        if (this.isDead) return;

        if (this.role === 'boss') {
            // Boss Phase 2 Check
            if (this.hp < this.maxHp * 0.6 && !this.phase2) {
                this.phase2 = true;
                this.vx = 3.2; // Move faster in Phase 2
                triggerScreenShake(20, 5);
                for (let i = 0; i < 40; i++) {
                    particles.push(new Particle(this.x + this.width/2, this.y + this.height/2, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, '#ff1744', 4, 20, false, true));
                }
            }

            if (this.summonCooldown > 0 && typeof currentLevel !== 'undefined' && currentLevel === 6) {
                this.summonCooldown--;
            }

            if (this.shootCooldown > 0) {
                this.shootCooldown--;
            } else if (Math.abs(player.x - this.x) < 580) {
                const isLevel6 = typeof currentLevel !== 'undefined' && currentLevel === 6;
                const isLevel3 = typeof currentLevel !== 'undefined' && currentLevel === 3;
                
                if (isLevel6 && this.phase2 && this.summonCooldown <= 0) {
                    // SUMMON MINIONS!
                    this.summonCooldown = 300;
                    this.shootCooldown = 60;
                    floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 40, "MINIONS, ATTACK!", '#ff1744', 30));
                    enemies.push(new Enemy(this.x - 100, this.y, this.patrolLeft, this.patrolRight, 'brute'));
                    enemies.push(new Enemy(this.x + 100, this.y, this.patrolLeft, this.patrolRight, 'assassin'));
                    triggerScreenShake(15, 6);
                } else if (isLevel3 && this.phase2 && Math.random() < 0.3) {
                    // UNBLOCKABLE SHOCKWAVE SLAM
                    this.shootCooldown = 100;
                    floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 40, "EARTHQUAKE!", '#ff3d00', 30));
                    triggerScreenShake(30, 10);
                    // Spawn huge shockwaves that sweep the arena
                    shockwaves.push(new Shockwave(this.x + this.width, this.y, 8, 45, '#ff3d00', false));
                    shockwaves.push(new Shockwave(this.x - 40, this.y, -8, 45, '#ff3d00', false));
                } else if (this.phase2 && Math.random() < 0.4) {
                    // Teleport Out Effect
                    for (let i = 0; i < 20; i++) {
                        particles.push(new Particle(this.x + this.width/2, this.y + this.height/2, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, '#ff1744', 3, 15));
                    }
                    
                    // Teleport to a new location
                    const teleX = player.x > this.x ? player.x + 180 : player.x - 180 - this.width;
                    if (teleX > this.patrolLeft && teleX < this.patrolRight) {
                        this.x = teleX;
                        this.shootCooldown = 30; // Quick shoot after teleport
                    } else {
                        this.shootCooldown = 60;
                    }
                } else {
                    this.shootCooldown = this.phase2 ? 70 : 130;
                    
                    const spellSpeed = player.x > this.x ? 7.8 : -7.8;
                    const launchX = player.x > this.x ? this.x + this.width + 5 : this.x - 20;
                    
                    const fireballs = this.phase2 ? (isLevel6 ? 5 : 3) : 1;
                    for (let f = 0; f < fireballs; f++) {
                        let yOffset = this.phase2 ? (f - 1) * 30 : 0;
                        projectiles.push(new Projectile(
                            launchX,
                            this.y + 40 + yOffset,
                            spellSpeed,
                            this.phase2 ? '#ff1744' : '#b033ff', 
                            this.phase2 ? 28 : 22,        
                            false      
                        ));
                    }

                    for (let i = 0; i < 5 * fireballs; i++) {
                        particles.push(new Particle(
                            launchX,
                            this.y + 40,
                            (Math.random() - 0.5) * 4,
                            (Math.random() - 0.5) * 3 - 2,
                            this.phase2 ? '#ff3d00' : '#8a2be2',
                            Math.random() * 2.5 + 1.5,
                            Math.random() * 10 + 10
                        ));
                    }
                }
            }
        }

        if (this.hurtTimer > 0) {
            this.hurtTimer--;
            this.vx *= 0.85; // Slide backwards horizontally
            this.vy *= 0.85; // Slide backwards in depth
            if (this.hurtTimer === 0) {
                if (this.hp <= 0) {
                    this.isDead = true;

                    // Drop Karma
                    const dropCount = this.role === 'boss' ? 40 : 5;
                    for (let i = 0; i < dropCount; i++) {
                        karmaOrbs.push(new KarmaOrb(this.x + this.width/2, this.y + this.height/2));
                    }
                    
                    // 25% chance to drop a Health Orb
                    if (Math.random() < 0.25) {
                        healthOrbs.push(new HealthOrb(this.x + this.width/2, this.y + this.height/2));
                    }

                    if (this.role === 'boss') {
                        triggerScreenShake(35, 12);
                        for (let i = 0; i < 50; i++) {
                            particles.push(new Particle(
                                this.x + this.width/2,
                                this.y + this.height/2,
                                (Math.random() - 0.5) * 14,
                                (Math.random() - 0.7) * 16 - 3,
                                '#ffd700', 
                                Math.random() * 5 + 3,
                                Math.random() * 45 + 20
                            ));
                        }
                    }
                } else if (this.state === 'knockdown') {
                    // Getting back up from knockdown
                    this.state = 'idle';
                    for (let i = 0; i < 8; i++) { // Dust puff on get-up
                        particles.push(new Particle(this.x + this.width/2, this.y + this.height, (Math.random() - 0.5) * 4, -Math.random() * 2, '#a1887f', Math.random() * 3 + 2, 10));
                    }
                }
            }
        } else if (this.isThrownProjectile) {
            // Act as a thrown weapon damaging other enemies!
            this.x += this.vx;
            this.y += this.vy;
            if (Math.abs(this.vx) < 2 || this.x <= this.patrolLeft || this.x >= this.patrolRight) {
                this.isThrownProjectile = false; 
            } else {
                for (let other of enemies) {
                    if (other !== this && !other.isDead && other.hurtTimer === 0 && Math.abs(other.y - this.y) < 40) {
                        if (Math.abs(other.x + other.width/2 - (this.x + this.width/2)) < (this.width + other.width)/2) {
                            other.takeDamage(60, this.x, true); // massive damage and knockdown
                            other.vx = this.vx * 0.6; // carry momentum
                            this.vx *= 0.5; // slow down after hit
                            hitstopFrames = 8;
                            triggerScreenShake(15, 5);
                        }
                    }
                }
            }
            
            // Apply bounds
            const currentLevelMinY = 260;
            const currentLevelMaxY = 530;
            if (this.y < currentLevelMinY) this.y = currentLevelMinY;
            if (this.y > currentLevelMaxY) this.y = currentLevelMaxY;
        } else if (this.role === 'archer') {
            this.flightAngle += 0.05;
            
            // Dive if near player
            const distToPlayer = Math.abs((this.x + this.width/2) - (player.x + player.width/2));
            if (distToPlayer < 250 && player.y > this.y) {
                this.y += 1.5; // Dive down (reduced from 3.5 for less erratic tracking)
            } else {
                // Return to sine wave flight
                const targetY = this.startY + Math.sin(this.flightAngle) * 60;
                this.y += (targetY - this.y) * 0.04; // Slower, smoother return
            }

            this.x += this.vx;
            if (this.x < this.patrolLeft) {
                this.x = this.patrolLeft;
                this.vx = Math.abs(this.vx) || 2.5;
                this.facing = 'right';
            } else if (this.x > this.patrolRight - this.width) {
                this.x = this.patrolRight - this.width;
                this.vx = -Math.abs(this.vx) || -2.5;
                this.facing = 'left';
            }
        } else if (this.role === 'caster') {
            const dx = (player.x + player.width/2) - (this.x + this.width/2);
            const dy = (player.y + player.height/2) - (this.y + this.height/2);
            const distToPlayer = Math.hypot(dx, dy);
            
            if (this.shootCooldown > 0) this.shootCooldown--;
            this.facing = dx > 0 ? 'right' : 'left';
            
            // Hover logic
            if (this.altitude < this.hoverHeight) {
                this.valtitude = 2.0;
            } else {
                this.valtitude = Math.sin(Date.now() / 300) * 0.5; // Hover bobbing
            }
            
            // Try to stay away from player
            if (distToPlayer < 200) {
                this.vx = -1.5; // Back away
                this.x += this.facing === 'right' ? this.vx : -this.vx;
            } else if (distToPlayer > 350) {
                this.vx = 1.5; // Move closer
                this.x += this.facing === 'right' ? this.vx : -this.vx;
            }
            
            if (this.shootCooldown <= 0 && distToPlayer < 400 && Math.abs(dy) < 150) {
                this.shootCooldown = 90;
                // Shoot tracking orb
                const projX = this.facing === 'right' ? this.x + this.width + 5 : this.x - 20;
                const projY = this.y - this.altitude + 10;
                const pDx = player.x + player.width/2 - projX;
                const pDy = player.y + player.height/2 - projY;
                const pDist = Math.hypot(pDx, pDy);
                
                const speed = 6;
                projectiles.push(new Projectile(projX, projY, (pDx/pDist)*speed, '#aa00ff', 25, false));
                projectiles[projectiles.length-1].vy = (pDy/pDist)*speed; // Add vertical velocity!
            }
        } else if (this.role === 'shielded') {
            const distToPlayer = Math.abs((this.x + this.width/2) - (player.x + player.width/2));
            const yDist = Math.abs((this.y + this.height) - (player.y + player.height));
            
            this.facing = player.x > this.x ? 'right' : 'left';
            
            if (distToPlayer < 60 && yDist < 60) {
                this.state = 'attack';
                if (this.hurtTimer <= 0) player.takeDamage(25, this.x + this.width/2);
            } else if (distToPlayer < 400 && yDist < 150) {
                this.state = 'run';
                // If player is attacking from front, block!
                if (player.isAttacking && distToPlayer < 120 && player.facing !== this.facing) {
                    this.isBlocking = true;
                    this.x += this.facing === 'right' ? 0.2 : -0.2; // Slow down while blocking
                } else {
                    this.isBlocking = false;
                    this.x += this.facing === 'right' ? this.vx : -this.vx;
                    // Move towards player Y
                    if (this.y < player.y - 10) this.y += this.vx;
                    else if (this.y > player.y + 10) this.y -= this.vx;
                }
            } else {
                this.state = 'idle';
            }
        } else {
            // Aggressive AI: Chase player if nearby
            const distToPlayer = Math.abs((this.x + this.width/2) - (player.x + player.width/2));
            const yDist = Math.abs((this.y + this.height) - (player.y + player.height));
            
            if (this.role === 'assassin') {
                if (this.evadeCooldown > 0) this.evadeCooldown--;
                if (this.shootCooldown > 0) this.shootCooldown--;
                
                // Assassin Evasion Logic
                if (distToPlayer < 90 && player.isAttacking && this.evadeCooldown === 0) {
                    this.evadeCooldown = 120;
                    this.vx = player.x > this.x ? -15 : 15;
                    this.vy = -3;
                    for(let i=0; i<8; i++) {
                        particles.push(new Particle(this.x+this.width/2, this.y+this.height, (Math.random()-0.5)*5, -Math.random()*2, '#a1887f', 3, 10));
                    }
                } else if (distToPlayer < 450 && yDist < 100 && this.shootCooldown === 0) {
                    this.shootCooldown = 150;
                    const spellSpeed = player.x > this.x ? 8 : -8;
                    const launchX = player.x > this.x ? this.x + this.width : this.x - 20;
                    projectiles.push(new Projectile(launchX, this.y + 30, spellSpeed, '#00e5ff', 25, false));
                    this.vx = 0; // stop to shoot
                }
            }
            
            if (this.role !== 'boss' && distToPlayer < 400 && yDist < 250) {
                // Chase mode on both X and Depth(Y) axes
                const moveSpeed = this.role === 'assassin' ? 3.2 : (this.role === 'brute' ? 1.0 : 2.5);
                const preferredDist = (this.role === 'assassin' || this.role === 'archer') ? 220 : 30; // Ranged enemies stay away
                
                if (distToPlayer > preferredDist) {
                    // Move closer
                    if (player.x < this.x && this.evadeCooldown < 110) {
                        this.vx = -moveSpeed;
                        this.facing = 'left';
                    } else if (player.x >= this.x && this.evadeCooldown < 110) {
                        this.vx = moveSpeed;
                        this.facing = 'right';
                    }
                } else if (distToPlayer < preferredDist - 50 && (this.role === 'assassin' || this.role === 'archer')) {
                    // Back away if too close!
                    if (player.x < this.x && this.evadeCooldown < 110) {
                        this.vx = moveSpeed * 0.8; // Back up right
                        this.facing = 'left';
                    } else if (player.x >= this.x && this.evadeCooldown < 110) {
                        this.vx = -moveSpeed * 0.8; // Back up left
                        this.facing = 'right';
                    }
                } else {
                    this.vx *= 0.8; // Stop and hold position
                }
                
                // Chase on Depth axis
                if (yDist > 5) {
                    // Depth tracking REMOVED for strict 2D
                    this.vy = 0;
                } else {
                    this.vy *= 0.5; // Friction on depth
                }
                
                // Basic Jump if player is higher (altitude) and close
                if (player.altitude > this.altitude + 20 && distToPlayer < 120 && this.valtitude === 0 && this.grounded) {
                    if (Math.random() < 0.015) { 
                        this.valtitude = 10.5; // Jump
                        this.grounded = false;
                    }
                }
            } else {
                // Regular Patrol
                if (this.x < this.patrolLeft) {
                    this.x = this.patrolLeft;
                    this.vx = Math.abs(this.vx) || 1.5;
                    this.facing = 'right';
                } else if (this.x > this.patrolRight - this.width) {
                    this.x = this.patrolRight - this.width;
                    this.vx = -Math.abs(this.vx) || -1.5;
                    this.facing = 'left';
                }
                this.vy *= 0.8; // Slow down depth movement
            }
            
            // Apply horizontal and depth movement
            this.x += this.vx;
            this.y += this.vy;
            
            // Depth Level Boundaries (Lane limits)
            const currentLevelMinY = 260;
            const currentLevelMaxY = 530;
            if (this.y < currentLevelMinY) this.y = currentLevelMinY;
            if (this.y > currentLevelMaxY) this.y = currentLevelMaxY;
        }

        // Gravity and Altitude physics
        if (this.role !== 'archer') {
            if (!this.grounded) {
                this.valtitude -= GRAVITY;
                this.altitude += this.valtitude;
                
                if (this.altitude <= 0) {
                    this.altitude = 0;
                    this.valtitude = 0;
                    this.grounded = true;
                }
            } else {
                this.valtitude = 0;
            }
        } else {
            // Flying enemies use altitude statically or wave
            this.altitude = 120; // Example altitude
        }

        // Deal contact damage (Disabled if enemy is in hitstun!)
        if (this.hurtTimer === 0 && this.state !== 'stunned' && this.checkCollision(player) && !player.invulnerable && player.hp > 0) {
            if (player.parryWindow > 0) {
                // PERFECT PARRY!
                this.state = 'stunned';
                this.hurtTimer = 180; // Long stun (3 seconds)
                hitstopFrames = 15;
                triggerScreenShake(20, 10);
                floatingTexts.push(new FloatingText(player.x, player.y - 40, "PARRY!", '#00e5ff', 30));
                
                // Parry spark explosion
                for(let i=0; i<15; i++) {
                    particles.push(new Particle(this.x+this.width/2, this.y+this.height/2, (Math.random()-0.5)*10, (Math.random()-0.5)*10, '#00e5ff', 3, 20));
                }
            } else if (!player.isShielding) {
                player.takeDamage(this.role === 'boss' ? 24 : (this.role === 'brute' ? 20 : 10), this.x + this.width/2);
            }
        }

        // Strict 2D Hit Detection (AABB using X and visual Y)
        const hitFrame = player.comboCount === 3 ? 20 : 15;
        if (player.isAttacking && player.state === 'attack' && player.attackTimer === hitFrame) {
            const playerVisualY = player.y - player.altitude;
            const enemyVisualY = this.y - this.altitude;

            // Check Y-axis overlap
            if (playerVisualY < enemyVisualY + this.height && playerVisualY + player.height > enemyVisualY) {
                const maceRange = player.isGiant ? 110 : 65;
                let maceX = player.facing === 'right' ? player.x + player.width/2 : player.x + player.width/2 - maceRange;
                let maceW = maceRange;

                if (maceX < this.x + this.width && maceX + maceW > this.x) {
                    let strikeDmg = player.isRudraMode ? 70 : 35; 
                    strikeDmg = Math.floor(strikeDmg * Math.pow(1.25, player.strengthLevel - 1));
                    if (player.comboCount === 3) strikeDmg *= 2; // 2x damage for finisher
                    if (player.isGiant) strikeDmg *= 2; // Giant deals 2x damage
                    this.takeDamage(strikeDmg, player.x + player.width/2, player.comboCount === 3); 
                }
            }
        }

        // Slam hit detection
        shockwaves.forEach(wave => {
            if (this.hurtTimer === 0 && wave.isPlayer &&
                wave.x < this.x + this.width &&
                wave.x + wave.width > this.x &&
                wave.y < this.y + this.height &&
                wave.y + wave.height > this.y) {
                
                this.takeDamage(wave.damage, wave.x + wave.width/2, false, true);
            }
        });
    }

    takeDamage(amount, sourceX, isComboFinisher = false, isSlam = false) {
        if (this.isDead || this.invulnerable) return;

        // Shielded enemy frontal block
        if (this.role === 'shielded' && this.isBlocking && Math.sign(sourceX - this.x) === (this.facing === 'right' ? 1 : -1)) {
            floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 10, "BLOCKED!", '#ffffff', 20));
            triggerScreenShake(4, 2);
            for (let i = 0; i < 5; i++) {
                particles.push(new Particle(this.facing === 'right' ? this.x + this.width : this.x, this.y + this.height/2, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, '#a0a0a0', 3, 10));
            }
            return;
        }

        this.hp -= amount;
        if (typeof player !== 'undefined' && !player.isUltimate) {
            player.rage += Math.floor(amount * 0.15);
            if (player.rage > player.maxRage) player.rage = player.maxRage;
        }
        
        if (isComboFinisher) {
            floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 18, `${amount} CRIT!`, '#ff3d00', 26));
        } else {
            floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 10, `${amount}`, '#ffd700', 20));
        }
        let knockbackIntensity = this.role === 'boss' ? 1.0 : (player.isRudraMode ? 6.0 : 3.0);
        
        // Only knockdown on explicitly heavy hits or combo finishers (removed flat damage >= 35 check)
        let isKnockdown = isComboFinisher || player.comboCount === 4; 
        
        if (isComboFinisher) knockbackIntensity *= 1.8; // Huge knockback on finisher
        if (player.comboCount === 4) knockbackIntensity *= 1.4; // Dash attack
        
        const knockbackDir = this.x + this.width/2 > sourceX ? knockbackIntensity : -knockbackIntensity;

        this.vx = knockbackDir; // Use vx instead of modifying x directly so they slide
        this.valtitude = isComboFinisher ? 5.5 : (isKnockdown ? 3.5 : 0); // Pop up into air on big hits
        
        // Aerial Juggling Logic!
        if (isSlam && this.role !== 'boss') {
            this.valtitude = 12.5; // Launcher!
            this.grounded = false;
        } else if (this.altitude > 10 && this.role !== 'boss') {
            this.valtitude = 5.0; // Juggle bounce!
            this.vx *= 0.5; // Keep them from flying too far away horizontally
            floatingTexts.push(new FloatingText(this.x + this.width/2, this.y - 30, "JUGGLE!", '#ffcc00', 16));
        }
        
        // Give player a slight vertical boost if attacking in mid-air
        if (!player.grounded) {
            player.valtitude = 3.5;
        }
        
        // Active enemies: short hurt timer unless knocked down
        this.hurtTimer = isKnockdown ? 40 : 6; 
        this.state = isKnockdown ? 'knockdown' : 'hurt';

        triggerScreenShake(player.isRudraMode ? 22 : (isKnockdown ? 18 : 14), player.isRudraMode ? 8 : (isKnockdown ? 6 : 5));
        
        hitstopFrames = this.role === 'boss' ? 8 : (player.isRudraMode ? 7 : (isComboFinisher ? 10 : 5));

        for (let i = 0; i < (this.role === 'boss' ? 18 : 8); i++) {
            particles.push(new Particle(
                this.x + this.width/2,
                this.y + this.height/2,
                (Math.random() - 0.5) * 8 + (knockbackDir * 0.4),
                (Math.random() - 0.6) * 6 - 2,
                '#1b5e20', 
                Math.random() * 3 + 2,
                Math.random() * 15 + 15
            ));
        }

        for (let i = 0; i < (player.isRudraMode ? 14 : 6); i++) {
            particles.push(new Particle(
                this.x + this.width/2,
                this.y + this.height/2,
                (Math.random() - 0.5) * 8,
                (Math.random() - 0.5) * 8,
                player.isRudraMode ? '#ff3d00' : '#ffd700', 
                Math.random() * 3 + 1,
                Math.random() * 22 + 10,
                false,
                player.isRudraMode
            ));
        }
    }

    checkCollision(rect) {
        const thisVisualY = this.y - this.altitude;
        const rectVisualY = rect.y - rect.altitude;
        return (this.x < rect.x + rect.width &&
                this.x + this.width > rect.x &&
                thisVisualY < rectVisualY + rect.height &&
                thisVisualY + this.height > rectVisualY);
    }

    draw(ctx, camX) {
        if (this.isDead) return;

        const drawX = this.x - camX;
        const drawY = this.y - this.altitude;

        ctx.save();

        let bodyColor, eyeColor;
        if (this.hurtTimer > 0) {
            ctx.shadowBlur = 15; ctx.shadowColor = '#ffffff';
            bodyColor = '#ffffff'; eyeColor = '#ffffff';
        } else {
            if (this.role === 'boss') { bodyColor = this.phase2 ? '#4a0e1c' : '#2e1c31'; eyeColor = this.phase2 ? '#ff1744' : '#ff3d00'; }
            else if (this.role === 'assassin') { bodyColor = '#263238'; eyeColor = '#00e5ff'; }
            else if (this.role === 'archer') { bodyColor = '#2a1b38'; eyeColor = '#ffff00'; }
            else if (this.role === 'brute') { bodyColor = '#142516'; eyeColor = '#ff3d00'; }
            else if (this.role === 'shielded') { bodyColor = '#4e342e'; eyeColor = '#ff6f00'; }
            else if (this.role === 'caster') { bodyColor = '#311b92'; eyeColor = '#ea80fc'; }
            else { bodyColor = '#3e2723'; eyeColor = '#ffff00'; }
        }

        const drawBodyPart = (ctx, x, y, w, h, r) => {
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
            ctx.fill();
        };

        const hipX = drawX + this.width / 2;
        const hipY = drawY + this.height * 0.65;

        // LF2 Knockdown and Flinch Rotations
        if (this.state === 'knockdown') {
            ctx.translate(hipX, drawY + this.height);
            ctx.rotate(this.facing === 'right' ? -Math.PI / 2.2 : Math.PI / 2.2); // Lie flat backwards
            ctx.translate(-hipX, -(drawY + this.height));
            ctx.translate(0, 15);
        } else if (this.state === 'hurt') {
            ctx.translate(hipX, hipY);
            ctx.rotate(this.facing === 'right' ? -0.3 : 0.3); // Flinch backwards
            ctx.translate(-hipX, -hipY);
        }

        const isRunning = Math.abs(this.vx) > 0.5 && this.vy === 0 && this.role !== 'archer';
        const walkCycle = isRunning ? (Date.now() / 150) % (Math.PI * 2) : 0;

        let lArmRot = isRunning ? Math.sin(walkCycle) * 0.8 : 0;
        let rArmRot = isRunning ? -Math.sin(walkCycle) * 0.8 : 0;
        let lLegRot = isRunning ? -Math.sin(walkCycle) * 0.9 : 0;
        let rLegRot = isRunning ? Math.sin(walkCycle) * 0.9 : 0;

        // Apply running bounce to the existing hipY
        const currentHipY = hipY + (isRunning ? Math.abs(Math.sin(walkCycle*2))*2 : 0);
        const shoulderX = hipX;
        const shoulderY = currentHipY - this.height * 0.35;

        ctx.fillStyle = bodyColor;

        if (this.role === 'archer') {
            // Flying Bat/Gargoyle
            const wingFlap = Math.sin(Date.now() / 80) * 0.8;
            
            // Wings
            ctx.save();
            ctx.translate(shoulderX, shoulderY);
            ctx.fillStyle = this.hurtTimer > 0 ? '#ffffff' : '#1a1025';
            
            // Left Wing
            ctx.save(); ctx.rotate(wingFlap);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-25, -20, -30, 0); ctx.quadraticCurveTo(-15, 10, 0, 10); ctx.fill();
            ctx.restore();
            
            // Right Wing
            ctx.save(); ctx.rotate(-wingFlap);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(25, -20, 30, 0); ctx.quadraticCurveTo(15, 10, 0, 10); ctx.fill();
            ctx.restore();
            ctx.restore();

            // Torso
            ctx.fillStyle = bodyColor;
            drawBodyPart(ctx, hipX - 10, shoulderY, 20, 20, 8);
            
            // Head
            drawBodyPart(ctx, shoulderX - 8, shoulderY - 14, 16, 14, 4);

            // Eyes
            if (this.hurtTimer === 0) {
                ctx.fillStyle = eyeColor; ctx.shadowBlur = 8; ctx.shadowColor = eyeColor;
                ctx.beginPath(); ctx.arc(shoulderX - 4, shoulderY - 8, 2, 0, Math.PI*2); ctx.arc(shoulderX + 4, shoulderY - 8, 2, 0, Math.PI*2); ctx.fill();
                ctx.shadowBlur = 0;
            }

            // Claws
            ctx.fillStyle = bodyColor;
            drawBodyPart(ctx, hipX - 6, currentHipY - 5, 4, 10, 2);
            drawBodyPart(ctx, hipX + 2, currentHipY - 5, 4, 10, 2);

        } else if (this.role === 'boss') {
            // Massive Boss
            const armW = 12, armH = 28;
            const legW = 14, legH = 26;

            // Back Leg
            ctx.save(); ctx.translate(hipX, currentHipY); ctx.rotate(rLegRot);
            drawBodyPart(ctx, -legW/2, 0, legW, legH, 4); ctx.restore();

            // Back Arm
            ctx.save(); ctx.translate(shoulderX, shoulderY); ctx.rotate(rArmRot);
            drawBodyPart(ctx, -armW/2, 0, armW, armH, 4); ctx.restore();

            // Torso
            ctx.beginPath(); ctx.moveTo(hipX - 22, shoulderY); ctx.lineTo(hipX + 22, shoulderY); ctx.lineTo(hipX + 16, currentHipY); ctx.lineTo(hipX - 16, currentHipY); ctx.fill();
            
            // Armor
            ctx.fillStyle = '#c5a059';
            ctx.fillRect(hipX - 18, shoulderY + 8, 36, 12);
            ctx.fillStyle = bodyColor;

            // Head & Horns
            drawBodyPart(ctx, shoulderX - 14, shoulderY - 24, 28, 24, 6);
            ctx.fillStyle = '#000000';
            ctx.beginPath(); ctx.moveTo(shoulderX - 10, shoulderY - 24); ctx.lineTo(shoulderX - 22, shoulderY - 40); ctx.lineTo(shoulderX - 4, shoulderY - 24); ctx.fill();
            ctx.beginPath(); ctx.moveTo(shoulderX + 10, shoulderY - 24); ctx.lineTo(shoulderX + 22, shoulderY - 40); ctx.lineTo(shoulderX + 4, shoulderY - 24); ctx.fill();
            
            // Front Leg
            ctx.fillStyle = bodyColor;
            ctx.save(); ctx.translate(hipX, currentHipY); ctx.rotate(lLegRot);
            drawBodyPart(ctx, -legW/2, 0, legW, legH, 4); ctx.restore();

            // Front Arm
            ctx.save(); ctx.translate(shoulderX, shoulderY); ctx.rotate(lArmRot);
            drawBodyPart(ctx, -armW/2, 0, armW, armH, 4); ctx.restore();

            // Eyes
            if (this.hurtTimer === 0) {
                ctx.fillStyle = eyeColor; ctx.shadowBlur = 12; ctx.shadowColor = eyeColor;
                ctx.beginPath(); ctx.arc(shoulderX - 8, shoulderY - 14, 3, 0, Math.PI*2); ctx.arc(shoulderX + 8, shoulderY - 14, 3, 0, Math.PI*2); ctx.fill();
            }

        } else {
            // Regular / Elite / Brute
            const isAssassin = this.role === 'assassin';
            const isBrute = this.role === 'brute';
            const armW = isBrute ? 9 : (isAssassin ? 7 : 5);
            const armH = isBrute ? 26 : (isAssassin ? 22 : 18);
            const legW = isBrute ? 10 : (isAssassin ? 8 : 6);
            const legH = isBrute ? 22 : (isAssassin ? 20 : 16);
            const headSize = isBrute ? 20 : (isAssassin ? 18 : 14);

            // Back Leg
            ctx.save(); ctx.translate(hipX, currentHipY); ctx.rotate(rLegRot);
            drawBodyPart(ctx, -legW/2, 0, legW, legH, 3); ctx.restore();

            // Back Arm
            ctx.save(); ctx.translate(shoulderX, shoulderY); ctx.rotate(rArmRot);
            drawBodyPart(ctx, -armW/2, 0, armW, armH, 2); ctx.restore();

            // Torso (Hunched)
            ctx.beginPath(); ctx.moveTo(hipX - 12, shoulderY); ctx.lineTo(hipX + 12, shoulderY); ctx.lineTo(hipX + 8, currentHipY); ctx.lineTo(hipX - 8, currentHipY); ctx.fill();

            // Head & Horns
            drawBodyPart(ctx, shoulderX - headSize/2, shoulderY - headSize + 2, headSize, headSize, 4);
            ctx.fillStyle = '#000000';
            ctx.beginPath(); ctx.moveTo(shoulderX - 4, shoulderY - headSize + 2); ctx.lineTo(shoulderX - 10, shoulderY - headSize - 8); ctx.lineTo(shoulderX, shoulderY - headSize + 2); ctx.fill();
            ctx.beginPath(); ctx.moveTo(shoulderX + 4, shoulderY - headSize + 2); ctx.lineTo(shoulderX + 10, shoulderY - headSize - 8); ctx.lineTo(shoulderX, shoulderY - headSize + 2); ctx.fill();

            // Front Leg
            ctx.fillStyle = bodyColor;
            ctx.save(); ctx.translate(hipX, currentHipY); ctx.rotate(lLegRot);
            drawBodyPart(ctx, -legW/2, 0, legW, legH, 3); ctx.restore();

            // Front Arm
            ctx.save(); ctx.translate(shoulderX, shoulderY); ctx.rotate(lArmRot);
            drawBodyPart(ctx, -armW/2, 0, armW, armH, 2); ctx.restore();

            // Eyes
            if (this.hurtTimer === 0) {
                ctx.fillStyle = eyeColor; ctx.shadowBlur = 8; ctx.shadowColor = eyeColor;
                ctx.beginPath(); ctx.arc(shoulderX - 4, shoulderY - headSize/2 + 2, 2, 0, Math.PI*2); ctx.arc(shoulderX + 4, shoulderY - headSize/2 + 2, 2, 0, Math.PI*2); ctx.fill();
            }
            
            ctx.shadowBlur = 0; // reset
            
            // Shield for Shielded Enemy
            if (this.role === 'shielded') {
                ctx.save();
                ctx.fillStyle = '#6d4c41'; 
                ctx.strokeStyle = '#d7ccc8'; 
                ctx.lineWidth = 3;
                const shieldX = this.facing === 'right' ? shoulderX + 15 : shoulderX - 15;
                ctx.translate(shieldX, shoulderY + 5);
                ctx.beginPath();
                ctx.rect(-6, -24, 12, 50);
                ctx.fill();
                ctx.stroke();
                if (this.isBlocking) {
                    ctx.shadowBlur = 10; ctx.shadowColor = '#ffffff';
                    ctx.strokeStyle = '#ffffff';
                    ctx.strokeRect(-6, -24, 12, 50);
                }
                ctx.restore();
            }
            
            // Caster Orbs
            if (this.role === 'caster') {
                ctx.save();
                ctx.fillStyle = '#aa00ff';
                ctx.shadowBlur = 10; ctx.shadowColor = '#aa00ff';
                const orbY = shoulderY - 10 + Math.sin(Date.now() / 150) * 5;
                ctx.beginPath(); ctx.arc(shoulderX - 22, orbY, 5, 0, Math.PI*2); ctx.fill();
                ctx.beginPath(); ctx.arc(shoulderX + 22, orbY, 5, 0, Math.PI*2); ctx.fill();
                ctx.restore();
            }
        }

        ctx.restore();
        ctx.save();
        const hpRatio = this.hp / this.maxHp;
        if (this.role === 'boss') {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(drawX - 10, drawY - 24, this.width + 20, 6);
            ctx.fillStyle = '#d50000'; 
            ctx.fillRect(drawX - 10, drawY - 24, (this.width + 20) * hpRatio, 6);
            ctx.strokeStyle = '#ffd700'; 
            ctx.lineWidth = 1;
            ctx.strokeRect(drawX - 10, drawY - 24, this.width + 20, 6);
        } else if (this.hp < this.maxHp && this.hp > 0) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(drawX, drawY - 12, this.width, 4);
            ctx.fillStyle = '#ff6f00'; 
            ctx.fillRect(drawX, drawY - 12, this.width * hpRatio, 4);
        }

        ctx.restore();
    }
}

class VanaraAlly {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 40;
        this.height = 65;
        this.vx = 0;
        this.vy = 0; // Depth movement
        this.altitude = 0;
        this.valtitude = 0;
        this.speed = 4.2;
        this.facing = 'right';
        this.state = 'idle';
        this.life = 400;
        this.maxLife = 400;
        this.attackCooldown = 0;
        this.target = null;
        this.grounded = false;
    }

    update() {
        this.life--;
        if (this.attackCooldown > 0) this.attackCooldown--;

        // Gravity & Collisions (Altitude)
        if (!this.grounded) {
            this.valtitude -= GRAVITY;
            this.altitude += this.valtitude;
            if (this.altitude <= 0) {
                this.altitude = 0;
                this.valtitude = 0;
                this.grounded = true;
            }
        }

        // Find nearest alive enemy
        let nearestEnemy = null;
        let minDist = 500;
        enemies.forEach(enemy => {
            if (!enemy.isDead) {
                const dist = Math.hypot(enemy.x - this.x, enemy.y - this.y);
                if (dist < minDist) {
                    minDist = dist;
                    nearestEnemy = enemy;
                }
            }
        });
        this.target = nearestEnemy;

        if (this.target) {
            this.state = 'run';
            if (this.target.x < this.x) {
                this.vx = -this.speed;
                this.facing = 'left';
            } else {
                this.vx = this.speed;
                this.facing = 'right';
            }
            
            // Chase depth
            if (Math.abs(this.target.y - this.y) > 10) {
                if (this.target.y < this.y) {
                    this.vy = -this.speed * 0.7;
                } else {
                    this.vy = this.speed * 0.7;
                }
            } else {
                this.vy *= 0.5;
            }

            // Attack if close enough
            const attackDist = 55;
            if (Math.abs(this.target.x - this.x) < attackDist && Math.abs(this.target.y - this.y) < 50) {
                this.vx = 0;
                this.state = 'attack';
                if (this.attackCooldown === 0) {
                    this.attackCooldown = 50; // Attack speed
                    
                    // Deal damage to target enemy
                    let dmg = 20;
                    if (player) dmg = Math.floor(dmg * Math.pow(1.25, player.strengthLevel - 1));
                    this.target.takeDamage(dmg, this.x + this.width/2);
                    
                    // Attack particles
                    for (let i = 0; i < 6; i++) {
                        particles.push(new Particle(
                            this.x + this.width/2 + (this.facing === 'right' ? 30 : -30),
                            this.y + 30,
                            (Math.random() - 0.5) * 4,
                            (Math.random() - 0.5) * 4,
                            '#00e5ff',
                            Math.random() * 2 + 1,
                            12
                        ));
                    }
                }
            }
        } else {
            this.state = 'idle';
            this.vx = 0;
            this.vy *= 0.5;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Boundary clamping
        const currentLevelMinY = 260;
        const currentLevelMaxY = 530;
        if (this.y < currentLevelMinY) this.y = currentLevelMinY;
        if (this.y > currentLevelMaxY) this.y = currentLevelMaxY;

        if (this.x < 0) this.x = 0;
        if (this.x > camera.viewportMaxX - this.width) this.x = camera.viewportMaxX - this.width;

        // Spawn cyan trail sparkles
        if (Math.random() < 0.12) {
            particles.push(new Particle(
                this.x + Math.random() * this.width,
                this.y + Math.random() * this.height,
                (Math.random() - 0.5) * 0.8,
                -Math.random() * 0.8,
                '#00e5ff',
                Math.random() * 1.5 + 1,
                Math.random() * 12 + 6
            ));
        }
    }

    draw(ctx, camX) {
        const alpha = Math.max(0, this.life / 100); // fade out at the end
        const drawX = this.x - camX;
        const drawY = this.y - this.altitude;

        ctx.save();
        ctx.globalAlpha = 0.55 * Math.min(1, alpha); // transparent spectral look

        // Draw a beautiful glowing cyan silhouette
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00e5ff';
        ctx.fillStyle = 'rgba(0, 229, 255, 0.4)';
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2.5;

        // KINEMATICS
        const isRunning = this.vx !== 0 && this.grounded;
        const walkCycle = isRunning ? (Date.now() / 120) % (Math.PI * 2) : 0;
        
        let lArmRot = isRunning ? Math.sin(walkCycle) * 0.8 : 0;
        let rArmRot = isRunning ? -Math.sin(walkCycle) * 0.8 : 0;
        let lLegRot = isRunning ? -Math.sin(walkCycle) * 0.9 : 0;
        let rLegRot = isRunning ? Math.sin(walkCycle) * 0.9 : 0;

        if (!this.grounded) {
            lLegRot = -0.3; rLegRot = 0.2;
            lArmRot = -0.5; rArmRot = 0.5;
        }
        if (this.state === 'attack') {
            lArmRot = 0; // Front arm extended
            rArmRot = -0.5;
            lLegRot = -0.3; 
            rLegRot = 0.3;
        }

        const hipX = drawX + 20;
        const hipY = drawY + 40 + (isRunning ? Math.abs(Math.sin(walkCycle*2))*2 : 0);
        const shoulderX = hipX;
        const shoulderY = hipY - 18;

        const bodyColor = 'rgba(0, 229, 255, 0.4)';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00e5ff';
        ctx.fillStyle = bodyColor;
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1.5;

        const drawBodyPart = (ctx, x, y, w, h, r) => {
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
            ctx.fill(); ctx.stroke();
        };

        // BACK LEG
        ctx.save();
        ctx.translate(hipX, hipY); ctx.rotate(rLegRot);
        drawBodyPart(ctx, -3, 0, 6, 14, 3);
        ctx.translate(0, 12);
        drawBodyPart(ctx, -2.5, 0, 5, 12, 2.5);
        ctx.restore();

        // BACK ARM
        ctx.save();
        ctx.translate(shoulderX, shoulderY); ctx.rotate(rArmRot);
        drawBodyPart(ctx, -2.5, 0, 5, 12, 2.5);
        ctx.translate(0, 10);
        drawBodyPart(ctx, -2, 0, 4, 10, 2);
        ctx.restore();

        // TORSO
        ctx.save();
        ctx.translate(hipX, hipY);
        ctx.beginPath();
        ctx.moveTo(-7, -20); ctx.lineTo(7, -20); ctx.lineTo(5, 2); ctx.lineTo(-5, 2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();

        // HEAD
        ctx.save();
        ctx.translate(shoulderX, shoulderY - 6);
        drawBodyPart(ctx, -5, -9, 10, 10, 5); // Human head
        
        // Helmet
        ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(-4, -15); ctx.lineTo(0, -18); ctx.lineTo(4, -15); ctx.lineTo(6, -7); ctx.fill(); ctx.stroke();
        ctx.fillRect(-7, -7, 14, 3);
        ctx.restore();

        // FRONT LEG
        ctx.save();
        ctx.translate(hipX, hipY); ctx.rotate(lLegRot);
        drawBodyPart(ctx, -3.5, 0, 7, 14, 3.5);
        ctx.translate(0, 12);
        drawBodyPart(ctx, -3, 0, 6, 12, 3);
        ctx.restore();

        // FRONT ARM
        ctx.save();
        ctx.translate(shoulderX, shoulderY); 
        
        if (this.state === 'attack') {
            const rot = this.facing === 'left' ? Math.PI / 2 : -Math.PI / 2;
            ctx.rotate(rot);
            drawBodyPart(ctx, -3, 0, 6, 13, 3);
            ctx.translate(0, 11);
            drawBodyPart(ctx, -2.5, 0, 5, 11, 2.5);
            
            // Sword
            ctx.translate(0, 10);
            if (this.facing === 'left') ctx.scale(-1, 1);
            ctx.rotate(Math.PI / 2);
            ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(35, -2); ctx.lineTo(40, 0); ctx.lineTo(35, 2); ctx.lineTo(-2, 3); ctx.fill(); ctx.stroke();
            ctx.fillRect(-4, -5, 4, 10); // Hilt
        } else {
            ctx.rotate(lArmRot);
            drawBodyPart(ctx, -3, 0, 6, 13, 3);
            ctx.translate(0, 11);
            drawBodyPart(ctx, -2.5, 0, 5, 11, 2.5);
        }
        ctx.restore();

        ctx.restore();
    }
}

// -------------------------------------------------------------
// SOULS-LIKE MULTI-LEVEL LOADER (Kishkindha -> Ocean -> Lanka)
// -------------------------------------------------------------
function loadLevel(levelNum) {
    // Clear all dynamic arrays
    projectiles = [];
    shockwaves = [];
    particles = [];
    vanaraAllies = [];
    levelTransitionActive = false;
    
    // Reset player position and velocities
    if (!player) {
        player = new Player(100, 480);
    } else {
        player.x = 100;
        player.y = 300;
        player.vx = 0;
        player.vy = 0;
        player.hp = player.maxHp;
        player.prana = player.maxPrana;
        player.isRudraMode = false;
        player.isShielding = false;
        player.isAttacking = false;
        player.isSlamming = false;
        player.isFlying = false;
        player.state = 'idle';
    }
    
    // Level Configurations
    currentLevel = levelNum;

    // Default Shrine & Portal setup (Locked to Y=480 for 2D)
    platforms = [
        { x: 1800, y: 480, width: 60, height: 60, type: 'shrine' },
        { x: 2080, y: 480, width: 60, height: 100, type: 'portal' }
    ];
    if (currentLevel >= 6) {
        platforms[1] = { x: 2380, y: 480, width: 80, height: 100, type: 'altar' }; // Final Altar
        camera.viewportMaxX = 2600;
    } else {
        camera.viewportMaxX = 2200;
    }

    // Generate Spike Traps for higher levels
    if (currentLevel >= 4) {
        for (let i = 0; i < currentLevel - 1; i++) {
            platforms.push({
                x: 600 + Math.random() * (camera.viewportMaxX - 1000),
                y: 480, // Flat 2D ground
                width: 100,
                height: 30,
                type: 'spike'
            });
        }
    }

    // Programmatically generate Diyas along the pathway borders (Y=260 and Y=530)
    diyas = [];
    for (let x = 100; x < camera.viewportMaxX; x += 250) {
        diyas.push({ x: x, y: 260 }); // Top border
        diyas.push({ x: x, y: 530 }); // Bottom border
    }

    enemies = [];

    // Programmatically generate extra enemies based on Level
    const baseEnemyCount = 8 + currentLevel * 3; 
    for (let i = 0; i < baseEnemyCount; i++) {
        let spawnX = 500 + Math.random() * (camera.viewportMaxX - 800);
        let spawnY = 480; // Flat 2D ground
        
        let type = 'foot_soldier';
        
        if (currentLevel === 1) {
            type = 'foot_soldier';
        } else if (currentLevel === 2) {
            type = Math.random() > 0.6 ? 'archer' : 'foot_soldier';
        } else if (currentLevel === 3) {
            type = Math.random() > 0.5 ? 'brute' : 'archer';
        } else if (currentLevel === 4) {
            type = Math.random() > 0.5 ? 'assassin' : 'shielded';
        } else if (currentLevel === 5) {
            let r = Math.random();
            type = r > 0.6 ? 'shielded' : (r > 0.3 ? 'caster' : 'assassin');
        } else if (currentLevel >= 6) {
            let r = Math.random();
            type = r > 0.6 ? 'caster' : (r > 0.3 ? 'shielded' : 'brute');
        }

        enemies.push(new Enemy(spawnX, spawnY, spawnX - 200, spawnX + 200, type));
    }

    // Boss Spawns (Locked to Y=480)
    if (currentLevel === 3) {
        enemies.push(new Enemy(1900, 480, 1600, 2100, 'boss')); // The Commander
    } else if (currentLevel === 5) {
        enemies.push(new Enemy(1900, 480, 1600, 2100, 'boss')); // The Sun Warrior
    } else if (currentLevel === 6) {
        enemies.push(new Enemy(2200, 480, 1800, 2500, 'boss')); // The Final Boss
    }
}

// -------------------------------------------------------------
// HUD MINI-MAP DRAWER 
// -------------------------------------------------------------
function drawMiniMap(ctx) {
    const mapWidth = 240;
    const mapHeight = 6;
    const mapX = canvas.width / 2 - mapWidth / 2;
    const mapY = 25;

    ctx.save();
    
    // Draw Timeline track
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.3)';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(mapX, mapY, mapWidth, mapHeight);
    ctx.strokeRect(mapX, mapY, mapWidth, mapHeight);

    // Timeline endpoints flags
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(mapX - 2, mapY - 4, 3, 14); 
    ctx.fillRect(mapX + mapWidth - 1, mapY - 4, 3, 14); 

    // Draw Player dot (Glowing orange)
    const playerRatio = player.x / camera.viewportMaxX;
    const playerDotX = mapX + mapWidth * playerRatio;
    ctx.fillStyle = '#ff6f00';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ff6f00';
    ctx.beginPath();
    ctx.arc(playerDotX, mapY + mapHeight/2, 5, 0, Math.PI * 2);
    ctx.fill();

    // Draw Boss dot if on Boss levels
    if (currentLevel === 3 || currentLevel === 5) {
        const boss = enemies.find(e => e.role === 'boss');
        if (boss && !boss.isDead) {
            const bossRatio = boss.x / camera.viewportMaxX;
            const bossDotX = mapX + mapWidth * bossRatio;
            ctx.fillStyle = '#d50000';
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#d50000';
            ctx.beginPath();
            ctx.arc(bossDotX, mapY + mapHeight/2, 4.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.restore();
}

// -------------------------------------------------------------
// ANCIENT HUD DRAW 
// -------------------------------------------------------------
function drawHUD(ctx, player) {
    ctx.save();

    // LF2 Character Portrait Box
    const portX = 20;
    const portY = 15;
    ctx.strokeStyle = player.isRudraMode ? '#ff3d00' : '#ffd700';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(portX, portY, 55, 55);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(portX, portY, 55, 55);

    // Draw Portrait Face
    ctx.fillStyle = player.isRudraMode ? '#e57373' : '#8d6e63';
    ctx.beginPath(); ctx.arc(portX + 27, portY + 28, 18, 0, Math.PI*2); ctx.fill(); // Head
    ctx.fillStyle = player.isRudraMode ? '#ff3d00' : '#ffea00';
    ctx.beginPath(); ctx.arc(portX + 20, portY + 25, 3, 0, Math.PI*2); ctx.arc(portX + 34, portY + 25, 3, 0, Math.PI*2); ctx.fill(); // Eyes
    ctx.fillStyle = '#b0bec5'; // Crown base
    ctx.fillRect(portX + 10, portY + 6, 34, 10);
    ctx.fillStyle = '#ffb300'; // Crown accent
    ctx.beginPath(); ctx.moveTo(portX + 27, portY); ctx.lineTo(portX + 22, portY + 10); ctx.lineTo(portX + 32, portY + 10); ctx.fill();

    const barStartX = 85;

    // 1. HP (Vigor) Bar Box
    ctx.strokeStyle = '#ffd700'; 
    ctx.lineWidth = 2.5;
    ctx.strokeRect(barStartX, 20, 204, 18);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(barStartX + 2, 22, 200, 14);
    
    ctx.fillStyle = '#d50000'; 
    const hpRatio = player.hp / player.maxHp;
    ctx.fillRect(barStartX + 2, 22, 200 * hpRatio, 14);

    // 2. Prana Bar Box
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(barStartX, 48, 154, 11);
    
    // Fill
    ctx.fillStyle = player.isRudraMode ? '#e65100' : '#448aff'; 
    const pranaRatio = player.prana / player.maxPrana;
    ctx.fillRect(barStartX + 2, 48, 150 * pranaRatio, 7);

    ctx.fillStyle = '#ffffff';
    ctx.font = '10px Inter';
    ctx.fillText('VIG', barStartX - 22, 33);
    ctx.fillText('STA', barStartX - 22, 56);
    ctx.fillText('RGE', barStartX - 22, 72);

    // 2.5 Rage Bar Box
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(barStartX, 64, 154, 11);
    
    // Fill
    ctx.fillStyle = player.rage >= player.maxRage ? '#ffea00' : '#b71c1c'; 
    const rageRatio = player.rage / player.maxRage;
    ctx.fillRect(barStartX + 2, 64, 150 * rageRatio, 7);

    // 3. Karma Display
    ctx.fillStyle = '#00e5ff';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#00e5ff';
    ctx.font = 'bold 16px "Metamorphous", serif';
    ctx.fillText('☸ ' + player.karma, 30, 95);

    ctx.restore();

    // 4. Ability Icon Panel (Top Right HUD)
    const hudWidth = 230;
    const hudX = canvas.width - hudWidth - 20;

    ctx.fillStyle = 'rgba(26, 15, 10, 0.85)';
    ctx.strokeStyle = player.isRudraMode ? '#ff3d00' : '#ffd700'; 
    ctx.lineWidth = 1.5;
    ctx.fillRect(hudX, 15, hudWidth, 45);
    ctx.strokeRect(hudX, 15, hudWidth, 45);

    ctx.fillStyle = player.isRudraMode ? '#ff3d00' : '#ff6f00';
    ctx.fillRect(hudX + 8, 23, 6, 28);

    // Level & weapon info
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10.5px "Cinzel", serif';
    const zoneNames = ["", "KISHKINDHA RUINS", "THE OCEAN SPIRES", "GATES OF LANKA", "THE INNER SANCTUM", "THE ASTRAL VOID"];
    ctx.fillText(`LVL ${currentLevel}: ${zoneNames[currentLevel] || "UNKNOWN"}`, hudX + 22, 31);

    ctx.fillStyle = player && player.isRudraMode ? '#ffea00' : '#ffd700';
    ctx.font = 'bold 8.5px "Inter", sans-serif';
    ctx.fillText(player && player.isGiant ? "GIANT MODE ENGAGED (G)" : (player && player.isRudraMode ? "ASTRAL FURY ENGAGED (DBL DMG)" : (player && player.isFlying ? "LEVITATION ENGAGED (K)" : (player && player.isShielding ? "SWORD SPIN ACTIVE" : "GROUND SLAM READY (Q)"))), hudX + 22, 46);

    ctx.restore();

    // 4. Draw HUD mini-map tracking
    if (!cutsceneActive && !levelTransitionActive) {
        drawMiniMap(ctx);
    }
}

// -------------------------------------------------------------
// DYNAMIC PARALLAX BACKGROUND (Sunset Ancient Kishkindha Forest)
// -------------------------------------------------------------
function drawBackground(ctx, camX) {
    ctx.save();

    // Weather System: Level 2 Lightning Flashes
    if (currentLevel === 2 && Math.random() < 0.015) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (Math.random() * 0.4 + 0.1) + ')';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Layer 1: Warm Twilight sunset (Slightly blueer/darker on Level 2!)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    
    if (currentLevel === 2) {
        // Dark stormy ocean sky
        skyGrad.addColorStop(0, '#0a0d1a');
        skyGrad.addColorStop(0.5, '#121626');
        skyGrad.addColorStop(1, '#05070f');
    } else {
        // Blazing saffron ruins sunset
        skyGrad.addColorStop(0, player && player.isRudraMode ? '#210603' : '#100604');
        skyGrad.addColorStop(0.4, player && player.isRudraMode ? '#751405' : '#421c0e'); 
        skyGrad.addColorStop(1, '#0e0604');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Layer 0: Extremely distant parallax (4% speed scroll)
    const layer0CamX = camX * 0.04;
    
    ctx.save();
    if (currentLevel === 2) {
        // Stormy blood-red sun/moon for Level 2
        ctx.fillStyle = 'rgba(213, 0, 0, 0.12)';
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.beginPath();
        ctx.arc(620 - layer0CamX * 0.3, 160, 80, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Divine saffron/gold glowing solar aura in Level 1 & 3
        ctx.fillStyle = 'rgba(255, 111, 0, 0.1)';
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.beginPath();
        ctx.arc(720 - layer0CamX * 0.3, 140, 100, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();

    // Distant mountain/skyline silhouettes in Layer 0
    ctx.fillStyle = currentLevel === 2 ? '#060912' : (player && player.isRudraMode ? '#120503' : '#0c0503');
    for (let i = 0; i < 6; i++) {
        const xPos = (i * 480) - layer0CamX;
        
        if (currentLevel === 2) {
            // Distant skyline silhouette of golden-dark Lanka spires
            ctx.beginPath();
            ctx.moveTo(xPos, canvas.height);
            ctx.lineTo(xPos + 60, 280);
            ctx.lineTo(xPos + 90, 240); // high spire tip
            ctx.lineTo(xPos + 100, 240);
            ctx.lineTo(xPos + 130, 280);
            ctx.lineTo(xPos + 220, 210); // massive central temple dome/spire
            ctx.lineTo(xPos + 250, 120); // main spire tip
            ctx.lineTo(xPos + 280, 210);
            ctx.lineTo(xPos + 400, 290);
            ctx.lineTo(xPos + 480, canvas.height);
            ctx.fill();
        } else {
            // Distant Kishkindha mountain ranges
            ctx.beginPath();
            ctx.moveTo(xPos, canvas.height);
            ctx.lineTo(xPos + 150, 180);
            ctx.lineTo(xPos + 220, 230);
            ctx.lineTo(xPos + 350, 140);
            ctx.lineTo(xPos + 480, canvas.height);
            ctx.fill();
        }
    }

    // Sunbeams / God Rays (Only on Level 1 & 3)
    if (currentLevel !== 2) {
        ctx.fillStyle = 'rgba(255, 111, 0, 0.04)';
        ctx.beginPath();
        ctx.moveTo(150, 0);
        ctx.lineTo(0, canvas.height);
        ctx.lineTo(250, canvas.height);
        ctx.lineTo(350, 0);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(600, 0);
        ctx.lineTo(400, canvas.height);
        ctx.lineTo(650, canvas.height);
        ctx.lineTo(800, 0);
        ctx.fill();
    }

    // Layer 1: Drifting Clouds / Celestial Dust (8% speed)
    const layer1CamX = camX * 0.08;
    ctx.fillStyle = currentLevel === 2 ? 'rgba(92, 107, 192, 0.15)' : 'rgba(255, 175, 100, 0.12)';
    for (let i = 0; i < 10; i++) {
        const xPos = (i * 380) - layer1CamX;
        ctx.beginPath();
        ctx.arc(xPos, 80 + Math.sin(i) * 30, 40, 0, Math.PI*2);
        ctx.arc(xPos + 40, 70 + Math.sin(i) * 30, 50, 0, Math.PI*2);
        ctx.arc(xPos + 80, 90 + Math.sin(i) * 30, 35, 0, Math.PI*2);
        ctx.fill();
    }

    // Layer 2: Silhouetted temple arches / distant spires (12% speed scroll)
    const layer2CamX = camX * 0.12;
    ctx.fillStyle = currentLevel === 2 ? '#0b0f1b' : (player.isRudraMode ? '#210b07' : '#160a07');
    for (let i = 0; i < 15; i++) {
        const xPos = (i * 320) - layer2CamX;
        
        if (currentLevel === 2) {
            // Draw distant spires silhouette instead of columns
            ctx.beginPath();
            ctx.moveTo(xPos, canvas.height);
            ctx.lineTo(xPos + 50, 150);
            ctx.lineTo(xPos + 100, canvas.height);
            ctx.fill();
        } else {
            ctx.fillRect(xPos, 80, 45, 400); 
            ctx.beginPath();
            ctx.arc(xPos + 22, 80, 175, Math.PI, 0); 
            ctx.fill();
        }
    }

    // Layer 3: Silhouettes of Kishkindha trees / stormy waves (35% speed scroll)
    const layer3CamX = camX * 0.35;
    ctx.fillStyle = currentLevel === 2 ? '#12182d' : (player.isRudraMode ? '#280c05' : '#1e0e0a');
    
    for (let i = 0; i < 20; i++) {
        const xPos = (i * 220) - layer3CamX;
        
        if (currentLevel === 2) {
            // Draw stormy ocean waves peaks
            ctx.beginPath();
            ctx.moveTo(xPos, canvas.height);
            ctx.quadraticCurveTo(xPos + 55, canvas.height - 40, xPos + 110, canvas.height);
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.arc(xPos, 200, 65, 0, Math.PI * 2);
            ctx.arc(xPos + 50, 220, 50, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillRect(xPos - 5, 200, 10, 160);
            ctx.fillRect(xPos + 45, 220, 10, 140);
        }
    }

    // Layer 4: The 2.5D Playable Arena Floor (Depth Lane)
    const currentLevelMinY = 260;
    const currentLevelMaxY = 530;
    const laneHeight = currentLevelMaxY - currentLevelMinY;

    const floorGrad = ctx.createLinearGradient(0, currentLevelMinY, 0, currentLevelMaxY);
    if (currentLevel === 2) {
        floorGrad.addColorStop(0, '#050711');
        floorGrad.addColorStop(0.05, '#3a4e8a'); // Edge glow path
        floorGrad.addColorStop(1, '#1b2342');
    } else {
        floorGrad.addColorStop(0, '#0c0603');
        floorGrad.addColorStop(0.05, '#6a3615'); // Edge glow path
        floorGrad.addColorStop(1, '#3b2515');
    }
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, currentLevelMinY, canvas.width, laneHeight);
    
    // Perspective grid/texture for the floor
    ctx.strokeStyle = currentLevel === 2 ? '#12182d' : '#28170d';
    ctx.lineWidth = 1.5;
    for (let z = currentLevelMinY + 15; z <= currentLevelMaxY; z += 45) {
        ctx.beginPath();
        ctx.moveTo(0, z);
        ctx.lineTo(canvas.width, z);
        ctx.stroke();
    }
    // Vertical perspective lines scrolling
    const floorCamX = camX % 80;
    for (let x = -80; x < canvas.width + 80; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x - floorCamX * 0.6, currentLevelMinY); // Top of lane is slower
        ctx.lineTo(x - floorCamX * 1.5, currentLevelMaxY); // Bottom is faster (pseudo-3D)
        ctx.stroke();
    }
    
    // Draw thick border marking the path
    ctx.strokeStyle = currentLevel === 2 ? '#5c6bc0' : '#ff6f00';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, currentLevelMinY);
    ctx.lineTo(canvas.width, currentLevelMinY);
    ctx.moveTo(0, currentLevelMaxY);
    ctx.lineTo(canvas.width, currentLevelMaxY);
    ctx.stroke();

    ctx.restore();
}

// -------------------------------------------------------------
// CORE PHYSICS LOOP & FRAME RENDERER
// -------------------------------------------------------------
let lastTime = performance.now();
let frames = 0;
let fps = 0;

function gameLoop(currentTime) {
    frames++;
    if (currentTime > lastTime + 1000) {
        fps = Math.round((frames * 1000) / (currentTime - lastTime));
        fpsCounter.innerText = `FPS: ${fps}`;
        frames = 0;
        lastTime = currentTime;
        
        if (player.hp > 0 && player.prana < player.maxPrana && !player.isRudraMode) {
            player.prana = Math.min(player.maxPrana, player.prana + (player.grounded ? 5.5 : 1.5));
        }
    }

    // COMBAT JUICE: HITSTOP IMPACT FREEZE TICKER!
    if (hitstopFrames > 0) {
        hitstopFrames--;
        renderFrame();
        requestAnimationFrame(gameLoop);
        return;
    }

    // COMPLETELY FREEZE GAME ENGINE IF IN SHRINE
    if (gameState === 'shrine') {
        requestAnimationFrame(gameLoop);
        return;
    }

    // 1. STATE PHYSICS TICKS (Normal game updates)
    if (gameState === 'playing' && !isVictory) {
        player.update();
        enemies.forEach(enemy => enemy.update(player));
        
        // Update Spectral Vanara Sena Allies
        vanaraAllies.forEach(ally => ally.update());
        vanaraAllies = vanaraAllies.filter(ally => ally.life > 0);
        
        shockwaves.forEach(wave => {
            wave.update();
            if (!wave.isPlayer && !player.invulnerable && player.hp > 0 &&
                wave.x < player.x + player.width &&
                wave.x + wave.width > player.x &&
                Math.abs(wave.y - player.y) < 40) {
                
                player.takeDamage(wave.damage, wave.x + wave.width/2);
            }
        });
        shockwaves = shockwaves.filter(wave => wave.life > 0);

        projectiles.forEach(proj => {
            proj.update();
            
            if (proj.isPlayerChakra) {
                enemies.forEach(enemy => {
                    const hitRange = enemy.role === 'archer' ? 90 : 30; // Archers get a bigger vertical hitbox to compensate for sine flight
                    if (!enemy.isDead && Math.abs(proj.y - enemy.y) < hitRange &&
                        proj.x < enemy.x + enemy.width &&
                        proj.x + proj.width > enemy.x) {
                        
                        enemy.takeDamage(proj.damage, proj.x);
                        proj.life = 0;
                    }
                });
            } else {
                // SPIN SHIELD DEFLECTION PARRIES
                if (player.isShielding) {
                    const playerShieldX = player.x + player.width/2 + (player.facing === 'right' ? 24 : -24);
                    const shieldBoundMin = playerShieldX - 18;
                    const shieldBoundMax = playerShieldX + 18;

                    if (proj.x < shieldBoundMax &&
                        proj.x + proj.width > shieldBoundMin &&
                        proj.y < player.y + player.height &&
                        proj.y + proj.height > player.y) {
                        
                        proj.dx = -proj.dx * 1.25; 
                        proj.isPlayerChakra = true; 
                        proj.color = '#ffd700'; 
                        triggerScreenShake(12, 3.5);
                        hitstopFrames = 3; 

                        for (let i = 0; i < 10; i++) {
                            particles.push(new Particle(
                                proj.x,
                                proj.y,
                                (Math.random() - 0.5) * 6 - (proj.dx * 0.15),
                                (Math.random() - 0.5) * 6,
                                '#ffd700',
                                Math.random() * 3 + 2,
                                Math.random() * 15 + 10
                            ));
                        }
                        return; 
                    }
                }

                const playerVisualY = player.y - player.altitude;
                if (!player.invulnerable && player.hp > 0 && 
                    proj.y < playerVisualY + player.height &&
                    proj.y + proj.height > playerVisualY &&
                    proj.x < player.x + player.width &&
                    proj.x + proj.width > player.x) {
                    
                    if (player.parryWindow > 0) {
                        proj.dx *= -1.5; // Reflect projectile!
                        proj.isPlayer = true;
                        proj.color = '#00e5ff'; // Change to parry color
                        hitstopFrames = 8;
                        triggerScreenShake(10, 5);
                        floatingTexts.push(new FloatingText(player.x, player.y - 40, "DEFLECT!", '#00e5ff', 24));
                    } else if (!player.isShielding) {
                        player.takeDamage(proj.damage, proj.x);
                        proj.life = 0;
                    } else {
                        proj.life = 0; // Shield simply blocks it
                    }
                }
            }
        });
        projectiles = projectiles.filter(proj => proj.life > 0);

        // Check Spike trap collisions
        platforms.forEach(plat => {
            if (plat.type === 'spike') {
                const playerVisualY = player.y - player.altitude;
                if (!player.invulnerable && player.hp > 0 &&
                    player.x + player.width > plat.x && player.x < plat.x + plat.width &&
                    playerVisualY + player.height > plat.y && playerVisualY < plat.y + plat.height) {
                    player.takeDamage(15, plat.x + plat.width/2);
                    player.vy = -4.5; // Knocked upward by spikes!
                }
                
                // Enemies can hit spikes too
                enemies.forEach(enemy => {
                    const enemyVisualY = enemy.y - enemy.altitude;
                    if (!enemy.isDead && enemy.hurtTimer === 0 &&
                        enemy.x + enemy.width > plat.x && enemy.x < plat.x + plat.width &&
                        enemyVisualY + enemy.height > plat.y && enemyVisualY < plat.y + plat.height) {
                        enemy.takeDamage(15, plat.x + plat.width/2);
                        enemy.vy = -4.5; // Bounce off spikes!
                        enemy.valtitude = 8; // Pop up visually
                        enemy.grounded = false;
                    }
                });
            }
        });

        // check Level Portal collision transitions!
        if (gameState === 'playing' && !levelTransitionActive && currentLevel < 6) {
            const portal = platforms.find(p => p.type === 'portal');
            const allEnemiesDead = typeof enemies !== 'undefined' && enemies.every(e => e.isDead);
            const playerVisualY = player.y - player.altitude;
            if (portal && allEnemiesDead &&
                player.x + player.width > portal.x &&
                player.x < portal.x + portal.width &&
                playerVisualY + player.height > portal.y && playerVisualY < portal.y + portal.height) {
                
                levelTransitionActive = true;
                levelTransitionTimer = 240; // 4 seconds fade transition for quotes
            }
        }

        if (levelTransitionActive) {
            levelTransitionTimer--;
            if (levelTransitionTimer <= 0) {
                loadLevel(currentLevel + 1); // Load next map
            }
        }

        // Victory cutscene trigger (Touch Altar in Level 6 with Boss dead)
        if (currentLevel === 6) {
            const lankiniBoss = enemies[enemies.length - 1];
            if (lankiniBoss && lankiniBoss.isDead && !cutsceneActive) {
                const altar = platforms.find(p => p.type === 'altar');
                const playerVisualY = player.y - player.altitude;
                if (player.x + player.width > altar.x &&
                    player.x < altar.x + altar.width &&
                    playerVisualY + player.height > altar.y && playerVisualY < altar.y + altar.height) {
                    
                    cutsceneActive = true;
                    cutsceneTimer = 180; 
                    player.vx = 0;
                    player.vy = 0;
                }
            }
        }

        // Altar Cutscene execution
        if (cutsceneActive) {
            cutsceneTimer--;
            player.y -= 0.16; 
            triggerScreenShake(5, 2);

            for (let i = 0; i < 4; i++) {
                particles.push(new Particle(
                    player.x + player.width/2 + (Math.random() - 0.5) * 80,
                    player.y + player.height,
                    (Math.random() - 0.5) * 3,
                    -Math.random() * 6 - 2,
                    Math.random() > 0.45 ? '#ffd700' : '#ff6f00',
                    Math.random() * 4 + 2,
                    Math.random() * 30 + 15,
                    true
                ));
            }

            if (cutsceneTimer <= 0) {
                cutsceneActive = false;
                isVictory = true;
                overlayTitle.innerText = "MAHADEV BLESSINGS";
                overlayTitle.style.color = '#ffd700'; 
                screenOverlay.classList.remove('hidden');
            }
        }
    }

    // Weather System: Rain and Ash Spawner
    if (gameState === 'playing' && !isVictory && !cutsceneActive) {
        if (currentLevel === 2) { // Rain
            for (let i = 0; i < 4; i++) {
                particles.push(new Particle(
                    camera.x + Math.random() * canvas.width * 1.5 - canvas.width * 0.25,
                    -10,
                    -3 + Math.random() * -1,
                    12 + Math.random() * 5,
                    'rgba(150, 180, 255, 0.4)',
                    Math.random() * 2 + 1,
                    Math.random() * 20 + 20
                ));
            }
        } else if (currentLevel === 3) { // Ember Ash
            for (let i = 0; i < 2; i++) {
                particles.push(new Particle(
                    camera.x + canvas.width + 10,
                    Math.random() * canvas.height,
                    -4 + Math.random() * -3,
                    -1 + Math.random() * 2,
                    'rgba(255, 87, 34, 0.7)',
                    Math.random() * 3 + 1,
                    Math.random() * 40 + 20
                ));
            }
        }
    }

    particles.forEach(p => p.update());
    particles = particles.filter(p => p.life > 0);
    floatingTexts.forEach(ft => ft.update());
    floatingTexts = floatingTexts.filter(ft => ft.life > 0);
    karmaOrbs.forEach(orb => orb.update(player));
    karmaOrbs = karmaOrbs.filter(orb => !orb.collected);
    
    healthOrbs.forEach(orb => orb.update(player));
    healthOrbs = healthOrbs.filter(orb => !orb.collected);

    // Smooth camera scroll follow (Freeze scroll during cutscene or transition)
    if (!cutsceneActive && !levelTransitionActive) {
        const targetCamX = player.x - canvas.width / 2 + player.width / 2;
        camera.x += (targetCamX - camera.x) * camera.smoothness;
        if (camera.x < camera.viewportMinX) camera.x = camera.viewportMinX;
        if (camera.x > camera.viewportMaxX - camera.width) camera.x = camera.viewportMaxX - camera.width;
    }

    renderFrame();
    requestAnimationFrame(gameLoop);
}

// -------------------------------------------------------------
// RENDER FRAME CONTEXT ROUTINE
// -------------------------------------------------------------
function renderFrame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (shakeTime > 0) {
        const shakeX = (Math.random() - 0.5) * shakeIntensity;
        const shakeY = (Math.random() - 0.5) * shakeIntensity;
        ctx.translate(shakeX, shakeY);
        shakeTime--;
    }

    // Parallax background
    drawBackground(ctx, camera.x);

    // Platforms
    platforms.forEach(plat => {
        ctx.save();

        if (plat.type === 'altar') {
            const drawX = plat.x - camera.x;
            const drawY = plat.y;

            ctx.fillStyle = '#3e2723';
            ctx.fillRect(drawX, drawY + 50, plat.width, plat.height - 50);
            
            ctx.fillStyle = '#ffd700';
            ctx.beginPath();
            ctx.moveTo(drawX + plat.width/2, drawY);
            ctx.lineTo(drawX + 12, drawY + 50);
            ctx.lineTo(drawX + plat.width - 12, drawY + 50);
            ctx.closePath();
            ctx.fill();

            const miniBoss = enemies[enemies.length - 1];
            ctx.fillStyle = (miniBoss && miniBoss.isDead) ? '#ff6f00' : '#7b1fa2'; 
            ctx.shadowBlur = 20;
            ctx.shadowColor = ctx.fillStyle;
            ctx.beginPath();
            ctx.arc(drawX + plat.width/2, drawY + 30, 10, 0, Math.PI*2);
            ctx.fill();
        } else if (plat.type === 'shrine') {
            const drawX = plat.x - camera.x;
            const drawY = plat.y;
            
            ctx.fillStyle = '#4e342e';
            ctx.fillRect(drawX, drawY + 30, plat.width, 30);
            
            ctx.fillStyle = '#00e5ff';
            ctx.shadowBlur = 20;
            ctx.shadowColor = '#00e5ff';
            ctx.beginPath();
            ctx.arc(drawX + plat.width/2, drawY + 15 + Math.sin(Date.now()/300)*5, 12, 0, Math.PI*2);
            ctx.fill();

            if (Math.abs(player.x - plat.x) < 80 && player.state !== 'dead') {
                ctx.fillStyle = '#ffffff';
                ctx.font = '10px "Inter", sans-serif';
                ctx.fillText('[ENTER] Meditate', drawX - 15, drawY - 15);
            }
        } else if (plat.type === 'portal') {
            // Draw magnificent carved stone archway portals at gates
            const drawX = plat.x - camera.x;
            const drawY = plat.y;
            
            // Stone Pillars sides
            ctx.fillStyle = '#3e2723';
            ctx.fillRect(drawX, drawY, 15, plat.height);
            ctx.fillRect(drawX + plat.width - 15, drawY, 15, plat.height);
            
            // Top connecting arch carved
            ctx.fillRect(drawX, drawY, plat.width, 18);
            ctx.fillStyle = '#ffd700';
            ctx.fillRect(drawX, drawY + 14, plat.width, 4);

            // Center gateway!
            const allDead = typeof enemies !== 'undefined' && enemies.every(e => e.isDead);
            if (allDead) {
                ctx.fillStyle = 'rgba(255, 111, 0, 0.35)';
            } else {
                ctx.fillStyle = 'rgba(255, 111, 0, 0.05)';
            }
            ctx.shadowBlur = 0;
            ctx.fillRect(drawX + 15, drawY + 18, plat.width - 30, plat.height - 18);
            
            if (allDead && Math.abs(player.x - plat.x) < 80 && player.state !== 'dead') {
                ctx.fillStyle = '#ffffff';
                ctx.font = '12px "Inter", sans-serif';
                ctx.fillText('PORTAL OPEN', drawX + plat.width/2 - 20, drawY - 15);
            }

        } else if (plat.type === 'spike') {
            const drawX = plat.x - camera.x;
            const drawY = plat.y;
            ctx.fillStyle = '#111';
            ctx.fillRect(drawX, drawY + plat.height - 10, plat.width, 10);
            ctx.fillStyle = '#607d8b'; // Metallic
            for(let i=0; i<plat.width; i+=12) {
                ctx.beginPath();
                ctx.moveTo(drawX + i, drawY + plat.height - 10);
                ctx.lineTo(drawX + i + 6, drawY);
                ctx.lineTo(drawX + i + 12, drawY + plat.height - 10);
                ctx.fill();
            }
        } else {
            // Sandstone spires or platform blocks
            ctx.fillStyle = currentLevel === 2 ? '#1e243b' : '#4e1a09'; 
            ctx.fillRect(plat.x - camera.x, plat.y, plat.width, plat.height);
            
            ctx.fillStyle = currentLevel === 2 ? '#5c6bc0' : '#ff6f00'; 
            ctx.fillRect(plat.x - camera.x, plat.y, plat.width, 4);

            ctx.strokeStyle = currentLevel === 2 ? '#0b0e1a' : '#210a04';
            ctx.lineWidth = 1.8;
            for (let i = plat.x + 60; i < plat.x + plat.width; i += 75) {
                ctx.beginPath();
                ctx.moveTo(i - camera.x, plat.y + 4);
                ctx.lineTo(i - camera.x, plat.y + plat.height);
                ctx.stroke();
            }
        }

        ctx.restore();
    });

    // Flickering Temple Diyas
    diyas.forEach(d => {
        const drawX = d.x - camera.x;
        const drawY = d.y;

        ctx.save();
        ctx.fillStyle = '#5d4037'; 
        ctx.beginPath();
        ctx.arc(drawX, drawY + 4, 7, 0, Math.PI, false);
        ctx.fill();

        ctx.strokeStyle = '#c5a059';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(drawX - 7, drawY + 4);
        ctx.lineTo(drawX + 7, drawY + 4);
        ctx.stroke();

        const flameHeight = Math.random() * 6 + 7;
        ctx.fillStyle = '#ff6f00';
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#ffd700';

        ctx.beginPath();
        ctx.moveTo(drawX - 3, drawY + 2);
        ctx.quadraticCurveTo(drawX, drawY - flameHeight, drawX + 3, drawY + 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(drawX - 1.5, drawY + 2);
        ctx.quadraticCurveTo(drawX, drawY - flameHeight * 0.6, drawX + 1.5, drawY + 2);
        ctx.closePath();
        ctx.fill();

        if (Math.random() > 0.94) {
            particles.push(new Particle(
                drawX + camera.x + (Math.random() - 0.5) * 4,
                drawY - 4,
                (Math.random() - 0.5) * 1.5,
                -Math.random() * 2 - 0.5,
                '#ffd700',
                Math.random() * 2.2 + 1,
                Math.random() * 20 + 15,
                true 
            ));
        }

        ctx.restore();
    });

    // Shockwaves
    shockwaves.forEach(wave => wave.draw(ctx, camera.x));

    // Y-Sorting (Depth Sorting) for 2.5D Illusion
    let renderQueue = [player, ...enemies, ...vanaraAllies];
    renderQueue.sort((a, b) => a.y - b.y); // Draw entities further back first
    
    renderQueue.forEach(entity => entity.draw(ctx, camera.x));

    // Projectiles
    projectiles.forEach(proj => proj.draw(ctx, camera.x));

    // Particles
    particles.forEach(p => p.draw(ctx, camera.x));
    floatingTexts.forEach(ft => ft.draw(ctx, camera.x));
    karmaOrbs.forEach(orb => orb.draw(ctx, camera.x));
    healthOrbs.forEach(orb => orb.draw(ctx, camera.x));

    ctx.restore(); 

    // Mandala Victory Cutscene Draw
    if (cutsceneActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.2)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(player.x + player.width/2 - camera.x, player.y + player.height/2, 240 - cutsceneTimer, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 111, 0, 0.15)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(player.x + player.width/2 - camera.x, player.y + player.height/2, 380 - cutsceneTimer * 1.5, 0, Math.PI * 2);
        ctx.stroke();

        const mandalaAlpha = (180 - cutsceneTimer) / 180;
        ctx.fillStyle = `rgba(255, 111, 0, ${mandalaAlpha * 0.15})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = `rgba(255, 215, 0, ${mandalaAlpha})`;
        ctx.font = '900 48px "Metamorphous", serif';
        ctx.textAlign = 'center';
        ctx.shadowBlur = 25;
        ctx.shadowColor = '#ff6f00';
        
        ctx.fillText("WARRIOR'S TRIUMPH", canvas.width / 2, canvas.height / 2 + 10);
        ctx.restore();
    }

    // Kurukshetra Transition Overlay & Bhagavad Gita Quotes
    if (levelTransitionActive) {
        ctx.save();
        
        // Fade in and fade out alpha logic based on 240 frames
        let transitionAlpha = 1;
        if (levelTransitionTimer > 180) {
            transitionAlpha = (240 - levelTransitionTimer) / 60; // Fade in
        } else if (levelTransitionTimer < 60) {
            transitionAlpha = levelTransitionTimer / 60; // Fade out
        }
        
        ctx.fillStyle = `rgba(12, 6, 4, ${Math.min(transitionAlpha + 0.3, 1)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw transition lore texts
        ctx.fillStyle = `rgba(255, 215, 0, ${transitionAlpha})`;
        ctx.font = 'bold 28px "Cinzel", serif';
        ctx.textAlign = 'center';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#ff6f00';
        
        let transitionText = "ENTERING THE OCEAN CROSSING SPIRES...";
        if (currentLevel === 2) transitionText = "APPROACHING THE GATES OF LANKA...";
        else if (currentLevel === 3) transitionText = "BREACHING THE INNER SANCTUM...";
        else if (currentLevel === 4) transitionText = "ENTERING THE ASTRAL VOID...";
        
        ctx.fillText(transitionText, canvas.width / 2, canvas.height / 2 - 40);
        
        // Bhagavad Gita Quotes
        const gitaQuotes = [
            "\"You have the right to work, but never to the fruit of work.\"",
            "\"For the soul there is neither birth nor death at any time.\"",
            "\"I am Time, the great destroyer of the worlds.\"",
            "\"When meditation is mastered, the mind is unwavering like the flame of a lamp in a windless place.\"",
            "\"There is neither this world nor the world beyond nor happiness for the one who doubts.\"",
            "\"Whenever there is a decline in righteousness, I manifest myself on earth.\""
        ];
        
        // Use currentLevel to pick a quote consistently for that transition
        const quoteIndex = (currentLevel - 1) % gitaQuotes.length;
        ctx.font = 'italic 20px "Cinzel", serif';
        ctx.fillStyle = `rgba(200, 180, 150, ${transitionAlpha})`;
        ctx.shadowBlur = 0;
        ctx.fillText(gitaQuotes[quoteIndex], canvas.width / 2, canvas.height / 2 + 20);
        ctx.fillText("- Bhagavad Gita", canvas.width / 2, canvas.height / 2 + 50);
        
        ctx.restore();
    }

    if (player.isRudraMode && !cutsceneActive && !levelTransitionActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 61, 0, 0.25)';
        ctx.lineWidth = 15;
        ctx.strokeRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
    }

    // Damage Vignette (LF2 Style Red Flashing Screen Edges)
    if (player.hurtTimer > 0 && !cutsceneActive && !levelTransitionActive) {
        ctx.save();
        const gradient = ctx.createRadialGradient(canvas.width/2, canvas.height/2, canvas.height/2, canvas.width/2, canvas.height/2, canvas.width);
        gradient.addColorStop(0, 'rgba(213, 0, 0, 0)');
        gradient.addColorStop(1, 'rgba(213, 0, 0, ' + (player.hurtTimer / 16) * 0.5 + ')');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
    }

    // Epic Boss Health Bar (Level 5)
    if (currentLevel === 5 && !cutsceneActive) {
        const ravana = enemies.find(e => e.role === 'boss');
        if (ravana && !ravana.isDead) {
            ctx.save();
            const barW = canvas.width - 160;
            const barH = 20;
            const barX = 80;
            const barY = canvas.height - 40;
            
            ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
            ctx.fillRect(barX, barY, barW, barH);
            
            const hpRatio = ravana.hp / ravana.maxHp;
            ctx.fillStyle = '#d50000';
            ctx.fillRect(barX, barY, barW * hpRatio, barH);
            
            ctx.strokeStyle = '#ffd700';
            ctx.lineWidth = 2;
            ctx.strokeRect(barX, barY, barW, barH);
            
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 16px "Cinzel", serif';
            ctx.textAlign = 'center';
            ctx.shadowBlur = 10;
            ctx.shadowColor = '#d50000';
            
            let bossName = "THE COMMANDER";
            if (currentLevel === 5) bossName = "THE SUN WARRIOR";
            if (currentLevel >= 6) bossName = "RAVANA, THE DEMON KING";
            
            ctx.fillText(bossName, canvas.width / 2, barY - 8);
            ctx.restore();
        }
    }

    // HUD static overlays
    drawHUD(ctx, player);
}

// Screen Shake Trigger Function
function triggerScreenShake(duration, intensity) {
    shakeTime = duration;
    shakeIntensity = intensity;
}

// Keyboard Input Event Listeners
window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    console.log("[DEBUG] KeyDown:", key, "GameState:", gameState);
    
    // Only register combat/movement keys if playing normally
    if (gameState === 'playing' || gameState === 'menu') {
        // Double-Tap Sprint Logic
        if ((key === 'a' || key === 'd') && !keys[key]) {
            const now = Date.now();
            if (lastKeyTap === key && (now - lastKeyTime) < 300) {
                keys.sprint = true;
                if (player) {
                    for(let i=0; i<15; i++) {
                        particles.push(new Particle(player.x + player.width/2, player.y + player.height, (Math.random()-0.5)*10, -Math.random()*4, '#ffffff', 3, 12));
                    }
                }
            }
            lastKeyTap = key;
            lastKeyTime = now;
        }

        if (key === 'a') keys.a = true;
        if (key === 'd') keys.d = true;
        if (key === 'b') keys.b = true;
        if (key === 'g' && gameState === 'playing' && player) {
            player.toggleGiant();
        }
        if (key === 'v' && gameState === 'playing' && player) {
            const pranaCost = 20;
            if (player.prana >= pranaCost) {
                if (vanaraAllies.length < 2) {
                    player.prana -= pranaCost;
                    vanaraAllies.push(new VanaraAlly(player.x, player.y));
                    
                    for (let i = 0; i < 20; i++) {
                        particles.push(new Particle(
                            player.x + player.width/2,
                            player.y + player.height/2,
                            (Math.random() - 0.5) * 5,
                            (Math.random() - 0.5) * 5,
                            '#00e5ff',
                            Math.random() * 3 + 2,
                            Math.random() * 15 + 10
                        ));
                    }
                    floatingTexts.push(new FloatingText(player.x + player.width/2, player.y - 15, "Soldiers Summoned!", "#00e5ff", 20));
                } else {
                    floatingTexts.push(new FloatingText(player.x + player.width/2, player.y - 10, "Max Soldiers Summoned!", "#ff3d00", 18));
                }
            } else {
                floatingTexts.push(new FloatingText(player.x + player.width/2, player.y - 10, "Need 20 Stamina!", "#00e5ff", 18));
            }
        }
        if (key === 'w' || key === 'arrowup') keys.w = true;
        if (key === 's' || key === 'arrowdown') keys.s = true;
        if (key === 'j') keys.j = true; // J is attack
        if (e.code === 'Space') { // Space is now jump
            // Mid-air air dash trigger!
            if (gameState === 'playing' && player && !player.grounded && !player.hasDoubleJumped && !player.isAttacking && !player.isSlamming && !player.isFlying && !player.isDashing) {
                const pranaCost = 10;
                if (player.prana >= pranaCost) {
                    player.prana -= pranaCost;
                    player.isDashing = true;
                    player.dashTimer = 14; 
                    player.dashCooldown = 30;
                    player.hasDoubleJumped = true;
                    player.state = 'dash';
                    player.invulnerable = true;
                    player.invulnerableTimer = 14;
                    player.vy = -1.2;
                    
                    for (let i = 0; i < 20; i++) {
                        particles.push(new Particle(
                            player.x + player.width/2,
                            player.y + player.height/2,
                            (Math.random() - 0.5) * 8 - (player.facing === 'right' ? 5 : -5),
                            (Math.random() - 0.5) * 4,
                            'rgba(255, 255, 255, 0.45)',
                            Math.random() * 4 + 2,
                            Math.random() * 15 + 10
                        ));
                    }
                    floatingTexts.push(new FloatingText(player.x + player.width/2, player.y - 10, "Air Dash!", "#ffd700", 18));
                }
            }
            keys.space = true;
        }
        if (key === 'l') {
            // Deprecated jump from L, moved to Spacebar
            keys.l = true;
        }
        if (key === 'q') keys.q = true;
        if (key === 'e') keys.e = true;
        if (key === 'k') keys.k = true;
        if (key === 'u') keys.u = true;
        if (key === 'i') keys.i = true;
        if (key === 'r') keys.r = true;
        if (e.key === 'Shift') keys.shift = true;
    }

    if (key === 'enter') {
        e.preventDefault(); // Prevent firing click on focused buttons
        if (gameState === 'menu') {
            startGame();
        } else if (gameState === 'playing') {
            const nearShrine = platforms.some(p => p.type === 'shrine' && Math.abs(player.x - p.x) < 150); // Increased interaction range
            if (nearShrine) openShrine();
        } else if (gameState === 'shrine') {
            attemptUpgrade();
        }
    }

    // Dev/Testing Shortcut: Press M to open shrine anywhere
    if (key === 'm' && gameState === 'playing') {
        openShrine();
    }

    if (gameState === 'shrine') {
        if (key === 'escape') closeShrine();
        if (key === 'arrowup' || key === 'w') {
            selectedUpgrade = (selectedUpgrade - 1 + 3) % 3;
            updateShrineUI();
        }
        if (key === 'arrowdown' || key === 's') {
            selectedUpgrade = (selectedUpgrade + 1) % 3;
            updateShrineUI();
        }
    }

    // Prevent default scrolling for game control keys
    if (['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key) || e.code === 'Space') {
        e.preventDefault();
    }
});

window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'a') { keys.a = false; keys.sprint = false; }
    if (key === 'd') { keys.d = false; keys.sprint = false; }
    if (key === 'b') keys.b = false;
    if (key === 'w' || key === 'arrowup') keys.w = false;
    if (key === 's' || key === 'arrowdown') keys.s = false;
    if (key === 'j') keys.j = false;
    if (e.code === 'Space') keys.space = false;
    if (key === 'q') keys.q = false;
    if (key === 'e') keys.e = false;
    if (key === 'k') keys.k = false;
    if (key === 'u') keys.u = false;
    if (key === 'i') keys.i = false;
    if (key === 'r') keys.r = false;
    if (key === 'l') keys.l = false;
    if (e.key === 'Shift') keys.shift = false;
});

// Restart button event
restartBtn.addEventListener('click', () => {
    gameState = 'playing';
    isVictory = false;
    cutsceneActive = false;
    levelTransitionActive = false;
    screenOverlay.classList.add('hidden');
    loadLevel(1);
});

// Start Game Function
function startGame() {
    gameState = 'playing';
    mainMenu.classList.add('hidden');
    if (document.activeElement) document.activeElement.blur(); // Fix UI stuck bug
    // Reset player completely for fresh start
    player.hp = player.maxHp;
    player.prana = player.maxPrana;
    player.isRudraMode = false;
    loadLevel(1);
}

startBtn.addEventListener('click', startGame);

// Shrine UI Functions
function openShrine() {
    if (!levelUpMenu) {
        levelUpMenu = document.getElementById('levelUpMenu');
        karmaPointsUI = document.getElementById('karmaPointsUI');
        upgRows = [
            document.getElementById('upg-vitality'),
            document.getElementById('upg-spirit'),
            document.getElementById('upg-strength')
        ];
        lvlSpans = [
            document.getElementById('lvl-vitality'),
            document.getElementById('lvl-spirit'),
            document.getElementById('lvl-strength')
        ];
        costSpans = [
            document.getElementById('cost-vitality'),
            document.getElementById('cost-spirit'),
            document.getElementById('cost-strength')
        ];
        
        // Add click listener for leave button
        const leaveShrineBtn = document.getElementById('leaveShrineBtn');
        if (leaveShrineBtn) {
            leaveShrineBtn.addEventListener('click', closeShrine);
        }
    }

    gameState = 'shrine';
    levelUpMenu.classList.remove('hidden');
    selectedUpgrade = 0;
    
    try {
        updateShrineUI();
    } catch(e) {
        console.error("Error in updateShrineUI:", e);
    }
    
    // Stop player movement
    player.vx = 0;
    player.vy = 0;
    player.state = 'idle';
    // Clear all keys so character doesn't randomly jump/move after exiting
    for (let k in keys) keys[k] = false;
}

function closeShrine() {
    gameState = 'playing';
    levelUpMenu.classList.add('hidden');
    
    // Snappy reset player velocities and keys to prevent sliding/jumping
    if (player) {
        player.vx = 0;
        player.vy = 0;
        player.state = 'idle';
    }
    for (let k in keys) keys[k] = false;
}

function updateShrineUI() {
    karmaPointsUI.innerText = player.karma;
    
    upgRows.forEach((row, i) => {
        if (i === selectedUpgrade) row.classList.add('active-upgrade');
        else row.classList.remove('active-upgrade');
    });

    lvlSpans[0].innerText = player.vitalityLevel;
    costSpans[0].innerText = player.vitalityLevel * 50;

    lvlSpans[1].innerText = player.spiritLevel;
    costSpans[1].innerText = player.spiritLevel * 50;

    lvlSpans[2].innerText = player.strengthLevel;
    costSpans[2].innerText = player.strengthLevel * 75;
}

function attemptUpgrade() {
    let cost = 0;
    if (selectedUpgrade === 0) { // Vitality
        cost = player.vitalityLevel * 50;
        if (player.karma >= cost) {
            player.karma -= cost;
            player.vitalityLevel++;
            player.maxHp += 20;
            player.hp = player.maxHp;
        }
    } else if (selectedUpgrade === 1) { // Spirit
        cost = player.spiritLevel * 50;
        if (player.karma >= cost) {
            player.karma -= cost;
            player.spiritLevel++;
            player.maxPrana += 20;
            player.prana = player.maxPrana;
        }
    } else if (selectedUpgrade === 2) { // Strength
        cost = player.strengthLevel * 75;
        if (player.karma >= cost) {
            player.karma -= cost;
            player.strengthLevel++;
        }
    }
    updateShrineUI();
}

// Initial setup
loadLevel(1);

// Start game loop
requestAnimationFrame(gameLoop);
