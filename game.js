(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const GROUND_Y = H - 70;
  const MOVE_ZONE_TOP = H - 220; // monkey can roam within this band above the ground
  const MONKEY_SPEED = 260; // px/sec
  const ARROW_SPEED = 620;
  const SHOOT_COOLDOWN = 0.32;
  const BALLOON_COLORS = ['#e84855', '#ff9f1c', '#ffd23f', '#2ec4b6', '#4361ee', '#c9184a', '#8ac926'];
  const HIGH_SCORE_KEY = 'monkeyBalloonHighScore';
  const CHARACTER_KEY = 'monkeyBalloonCharacter';
  const CHARACTERS = ['monkey', 'gingerbread'];
  const CHARACTER_NAMES = { monkey: 'Monkey', gingerbread: 'Cardboard Gingerbread Man' };

  const POWERUP_CHANCE = 0.16;
  const POWERUP_DURATION = 8;
  const POWER_INFO = {
    speed: { color: '#39ff14', label: 'SPEED BOOST', speedMult: 1.7 },
    triple: { color: '#ff6b35', label: 'TRIPLE SHOT' },
    homing: { color: '#9b5de5', label: 'HOMING ARROWS' },
  };
  const POWER_TYPES = Object.keys(POWER_INFO);
  const TRIPLE_SPREAD = 0.32; // radians between each of the 3 arrows

  let state = 'start'; // start | playing | gameover
  let lastTime = 0;
  let score = 0;
  let lives = 3;
  let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  let elapsed = 0;
  let spawnTimer = 0;
  let spawnInterval = 1.4;
  let shootTimer = 0;
  let screenFlash = 0;
  let character = CHARACTERS.includes(localStorage.getItem(CHARACTER_KEY))
    ? localStorage.getItem(CHARACTER_KEY)
    : 'monkey';

  const keys = { left: false, right: false, up: false, down: false };

  const monkey = {
    x: W / 2,
    y: GROUND_Y,
    w: 54,
    h: 60,
    facing: 1,
    walkCycle: 0,
  };

  let arrows = [];
  let balloons = [];
  let particles = [];
  let textPopups = [];
  const powerups = { speed: 0, triple: 0, homing: 0 };

  function resetGame() {
    score = 0;
    lives = 3;
    elapsed = 0;
    spawnTimer = 0;
    spawnInterval = 1.4;
    shootTimer = 0;
    monkey.x = W / 2;
    monkey.y = GROUND_Y;
    arrows = [];
    balloons = [];
    particles = [];
    textPopups = [];
    powerups.speed = 0;
    powerups.triple = 0;
    powerups.homing = 0;
    screenFlash = 0;
  }

  // ---------- Input ----------
  window.addEventListener('keydown', (e) => {
    switch (e.code) {
      case 'ArrowLeft': keys.left = true; e.preventDefault(); break;
      case 'ArrowRight': keys.right = true; e.preventDefault(); break;
      case 'ArrowUp': keys.up = true; e.preventDefault(); break;
      case 'ArrowDown': keys.down = true; e.preventDefault(); break;
      case 'KeyC':
        if (state !== 'playing') {
          character = CHARACTERS[(CHARACTERS.indexOf(character) + 1) % CHARACTERS.length];
          localStorage.setItem(CHARACTER_KEY, character);
        }
        break;
      case 'Space':
        e.preventDefault();
        if (state === 'start') {
          state = 'playing';
          resetGame();
        } else if (state === 'gameover') {
          state = 'playing';
          resetGame();
        } else if (state === 'playing') {
          shoot();
        }
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'ArrowLeft': keys.left = false; break;
      case 'ArrowRight': keys.right = false; break;
      case 'ArrowUp': keys.up = false; break;
      case 'ArrowDown': keys.down = false; break;
    }
  });

  function shoot() {
    if (shootTimer > 0) return;
    shootTimer = SHOOT_COOLDOWN;
    const homing = powerups.homing > 0;
    const originX = monkey.x + monkey.facing * 18;
    const originY = monkey.y - 46;

    const angles = powerups.triple > 0 ? [-TRIPLE_SPREAD, 0, TRIPLE_SPREAD] : [0];
    for (const angle of angles) {
      arrows.push({
        x: originX,
        y: originY,
        vx: Math.sin(angle) * ARROW_SPEED,
        vy: -Math.cos(angle) * ARROW_SPEED,
        homing,
      });
    }
  }

  // ---------- Spawning ----------
  function spawnBalloon() {
    const radius = 18 + Math.random() * 16;
    const powerType = Math.random() < POWERUP_CHANCE
      ? POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)]
      : null;
    balloons.push({
      x: radius + Math.random() * (W - radius * 2),
      y: H + radius + 10,
      vy: -(50 + Math.random() * 50 + elapsed * 1.2),
      radius,
      color: powerType ? POWER_INFO[powerType].color : BALLOON_COLORS[Math.floor(Math.random() * BALLOON_COLORS.length)],
      swayFreq: 0.6 + Math.random() * 1.2,
      swayAmp: 15 + Math.random() * 25,
      swayPhase: Math.random() * Math.PI * 2,
      baseX: 0,
      powerType,
    });
    balloons[balloons.length - 1].baseX = balloons[balloons.length - 1].x;
  }

  function spawnTextPopup(x, y, text, color) {
    textPopups.push({ x, y, text, color, life: 1.2, maxLife: 1.2 });
  }

  function activatePower(type, x, y) {
    powerups[type] = POWERUP_DURATION;
    spawnTextPopup(x, y, POWER_INFO[type].label + '!', POWER_INFO[type].color);
  }

  function spawnPop(x, y, color) {
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 160;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.5 + Math.random() * 0.3,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  // ---------- Update ----------
  function update(dt) {
    elapsed += dt;
    if (shootTimer > 0) shootTimer -= dt;
    if (screenFlash > 0) screenFlash -= dt * 2;

    for (const type of POWER_TYPES) {
      if (powerups[type] > 0) powerups[type] = Math.max(0, powerups[type] - dt);
    }

    // Monkey movement
    const speedMult = powerups.speed > 0 ? POWER_INFO.speed.speedMult : 1;
    let dx = 0, dy = 0;
    if (keys.left) { dx -= 1; monkey.facing = -1; }
    if (keys.right) { dx += 1; monkey.facing = 1; }
    if (keys.up) dy -= 1;
    if (keys.down) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      monkey.x += (dx / len) * MONKEY_SPEED * speedMult * dt;
      monkey.y += (dy / len) * MONKEY_SPEED * speedMult * dt;
      monkey.walkCycle += dt * 10;
    }
    monkey.x = clamp(monkey.x, monkey.w / 2, W - monkey.w / 2);
    monkey.y = clamp(monkey.y, MOVE_ZONE_TOP, GROUND_Y);

    // Spawning
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnBalloon();
      spawnTimer = spawnInterval;
      spawnInterval = Math.max(0.5, 1.4 - elapsed * 0.01);
    }

    // Arrows
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      if (a.homing) {
        let nearest = null;
        let nearestDist = Infinity;
        for (const b of balloons) {
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          if (d < nearestDist) { nearestDist = d; nearest = b; }
        }
        if (nearest) {
          const dx = nearest.x - a.x;
          const dy = nearest.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const desiredVx = (dx / dist) * ARROW_SPEED;
          const desiredVy = (dy / dist) * ARROW_SPEED;
          const steer = Math.min(1, 6 * dt);
          a.vx += (desiredVx - a.vx) * steer;
          a.vy += (desiredVy - a.vy) * steer;
        }
      }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.y < -20 || a.x < -20 || a.x > W + 20) arrows.splice(i, 1);
    }

    // Balloons
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.y += b.vy * dt;
      b.x = b.baseX + Math.sin(elapsed * b.swayFreq + b.swayPhase) * b.swayAmp;
      b.x = clamp(b.x, b.radius, W - b.radius);
      if (b.y < -b.radius - 20) {
        balloons.splice(i, 1);
        loseLife();
      }
    }

    // Collisions: arrows vs balloons
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      for (let j = balloons.length - 1; j >= 0; j--) {
        const b = balloons[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < b.radius + 6) {
          spawnPop(b.x, b.y, b.color);
          if (b.powerType) {
            activatePower(b.powerType, b.x, b.y);
            score += 25;
          } else {
            score += Math.max(5, Math.round(40 - b.radius));
          }
          balloons.splice(j, 1);
          arrows.splice(i, 1);
          break;
        }
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;
    }

    // Text popups
    for (let i = textPopups.length - 1; i >= 0; i--) {
      const t = textPopups[i];
      t.life -= dt;
      if (t.life <= 0) { textPopups.splice(i, 1); continue; }
      t.y -= 30 * dt;
    }
  }

  function loseLife() {
    lives -= 1;
    screenFlash = 1;
    if (lives <= 0) {
      state = 'gameover';
      if (score > highScore) {
        highScore = score;
        localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      }
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // ---------- Drawing ----------
  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#4aa8d8');
    grad.addColorStop(1, '#bfe9f5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    drawCloud(120, 90, 1);
    drawCloud(650, 60, 1.3);
    drawCloud(400, 140, 0.8);

    // ground
    const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    groundGrad.addColorStop(0, '#6ab04c');
    groundGrad.addColorStop(1, '#4c8a35');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, GROUND_Y + 20, W, H - GROUND_Y - 20);
    ctx.fillStyle = '#588f3a';
    ctx.fillRect(0, GROUND_Y + 20, W, 8);
  }

  function drawCloud(cx, cy, scale) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 30 * scale, 18 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 28 * scale, cy + 6 * scale, 24 * scale, 15 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 28 * scale, cy + 8 * scale, 20 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMonkey() {
    const { x, y, facing } = monkey;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);

    const bob = Math.sin(monkey.walkCycle) * 2;

    // tail
    ctx.strokeStyle = '#7a4a2b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-14, -20 + bob);
    ctx.quadraticCurveTo(-34, -10 + bob, -24, 6 + bob);
    ctx.stroke();

    // body
    ctx.fillStyle = '#a5673f';
    roundRect(-16, -46 + bob, 32, 40, 14);
    ctx.fill();

    // belly
    ctx.fillStyle = '#e8c9a0';
    roundRect(-10, -34 + bob, 20, 26, 10);
    ctx.fill();

    // head
    ctx.fillStyle = '#a5673f';
    ctx.beginPath();
    ctx.arc(0, -56 + bob, 16, 0, Math.PI * 2);
    ctx.fill();

    // ears
    ctx.beginPath();
    ctx.arc(-13, -62 + bob, 6, 0, Math.PI * 2);
    ctx.arc(13, -62 + bob, 6, 0, Math.PI * 2);
    ctx.fill();

    // face
    ctx.fillStyle = '#e8c9a0';
    ctx.beginPath();
    ctx.ellipse(3, -53 + bob, 9, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // eye
    ctx.fillStyle = '#2b1c12';
    ctx.beginPath();
    ctx.arc(6, -56 + bob, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // legs
    ctx.fillStyle = '#7a4a2b';
    roundRect(-14, -8 + bob, 10, 16, 4);
    ctx.fill();
    roundRect(4, -8 + bob, 10, 16, 4);
    ctx.fill();

    // arm holding bow (front arm)
    ctx.strokeStyle = '#a5673f';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -36 + bob);
    ctx.lineTo(26, -30 + bob);
    ctx.stroke();

    // bow
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(30, -32 + bob, 18, -Math.PI * 0.6, Math.PI * 0.6);
    ctx.stroke();
    ctx.strokeStyle = '#d8c39a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(30 + Math.cos(-Math.PI * 0.6) * 18, -32 + bob + Math.sin(-Math.PI * 0.6) * 18);
    ctx.lineTo(30 + Math.cos(Math.PI * 0.6) * 18, -32 + bob + Math.sin(Math.PI * 0.6) * 18);
    ctx.stroke();

    ctx.restore();
  }

  // ---------- Cardboard gingerbread man ----------
  const BOX_FRONT = '#c8945a';
  const BOX_TOP = '#ddb07a';
  const BOX_SIDE = '#a87640';
  const BOX_EDGE = '#6e4a24';
  const TAPE = 'rgba(214, 190, 140, 0.85)';
  const BOX_DEPTH = 5;

  // A little 3D cardboard box: front face, top face, side face, flap seam and tape.
  function drawBox(x, y, w, h, opts = {}) {
    const d = opts.depth ?? BOX_DEPTH;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = BOX_EDGE;

    // top face
    ctx.fillStyle = BOX_TOP;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + d, y - d);
    ctx.lineTo(x + w + d, y - d);
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // side face
    ctx.fillStyle = BOX_SIDE;
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w + d, y - d);
    ctx.lineTo(x + w + d, y + h - d);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // front face
    ctx.fillStyle = BOX_FRONT;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // flap seam across the top face
    ctx.strokeStyle = 'rgba(110, 74, 36, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + d / 2, y - d / 2);
    ctx.lineTo(x + w + d / 2, y - d / 2);
    ctx.stroke();

    // packing tape strip down the front
    if (opts.tape) {
      ctx.fillStyle = TAPE;
      const tw = Math.min(6, w * 0.3);
      ctx.fillRect(x + w / 2 - tw / 2, y, tw, Math.min(h, opts.tape));
    }
  }

  // White icing squiggle across a box (like the trim on a gingerbread cookie)
  function drawIcingZigzag(x1, x2, y, amp) {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const steps = Math.max(2, Math.round((x2 - x1) / 4));
    for (let i = 0; i <= steps; i++) {
      const px = x1 + ((x2 - x1) * i) / steps;
      const py = y + (i % 2 === 0 ? -amp : amp);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  function drawGingerbread() {
    const { x, y, facing } = monkey;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);

    const bob = Math.sin(monkey.walkCycle) * 2;
    const stride = Math.sin(monkey.walkCycle) * 3;

    // legs (two boxes, alternating with the walk cycle)
    drawBox(-15, -12 + bob - stride * 0.5, 12, 20 + stride * 0.5, { depth: 4 });
    drawBox(3, -12 + bob + stride * 0.5, 12, 20 - stride * 0.5, { depth: 4 });
    drawIcingZigzag(-14, -4, 4 + bob, 1.5);
    drawIcingZigzag(4, 14, 4 + bob, 1.5);

    // back arm (box sticking out behind)
    drawBox(-30, -44 + bob, 14, 10, { depth: 4 });
    drawIcingZigzag(-29, -24, -39 + bob, 1.5);

    // torso: the big box
    drawBox(-17, -50 + bob, 34, 40, { tape: 14 });

    // gumdrop buttons
    const gumdrops = ['#e84855', '#2ec4b6', '#ffd23f'];
    gumdrops.forEach((c, i) => {
      const by = -40 + i * 11 + bob;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, by, 3.6, Math.PI, 0);
      ctx.lineTo(3.6, by + 2.4);
      ctx.lineTo(-3.6, by + 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(-1.6, by - 2, 1.4, 1.4);
    });

    // "THIS SIDE UP" arrows stencilled on the torso
    ctx.strokeStyle = 'rgba(70, 45, 20, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-11, -16 + bob); ctx.lineTo(-11, -24 + bob);
    ctx.moveTo(-13.5, -21.5 + bob); ctx.lineTo(-11, -24 + bob); ctx.lineTo(-8.5, -21.5 + bob);
    ctx.stroke();

    // head box
    drawBox(-14, -76 + bob, 28, 24, { tape: 6 });

    // icing smile + eyes, drawn like piped frosting
    ctx.fillStyle = '#2b1c12';
    ctx.beginPath();
    ctx.arc(-1, -68 + bob, 2, 0, Math.PI * 2);
    ctx.arc(8, -68 + bob, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(3.5, -63 + bob, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // rosy cheek
    ctx.fillStyle = 'rgba(232, 72, 85, 0.45)';
    ctx.beginPath();
    ctx.arc(11, -61 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // icing trim along the head's bottom edge
    drawIcingZigzag(-12, 12, -55 + bob, 1.2);

    // front arm (box reaching toward the bow)
    drawBox(14, -40 + bob, 14, 10, { depth: 4 });
    drawIcingZigzag(22, 27, -35 + bob, 1.5);

    // bow (same as the monkey's so aiming feels identical)
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(30, -32 + bob, 18, -Math.PI * 0.6, Math.PI * 0.6);
    ctx.stroke();
    ctx.strokeStyle = '#d8c39a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(30 + Math.cos(-Math.PI * 0.6) * 18, -32 + bob + Math.sin(-Math.PI * 0.6) * 18);
    ctx.lineTo(30 + Math.cos(Math.PI * 0.6) * 18, -32 + bob + Math.sin(Math.PI * 0.6) * 18);
    ctx.stroke();

    ctx.restore();
  }

  function drawPlayer() {
    if (character === 'gingerbread') drawGingerbread();
    else drawMonkey();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawArrows() {
    for (const a of arrows) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(Math.atan2(a.vx, -a.vy));

      if (a.homing) {
        ctx.fillStyle = 'rgba(155, 93, 229, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#3a2a1a';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -10);
      ctx.stroke();
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(-5, -6);
      ctx.lineTo(5, -6);
      ctx.closePath();
      ctx.fill();
      // fletching
      ctx.fillStyle = a.homing ? '#9b5de5' : '#e84855';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(-5, 20);
      ctx.lineTo(0, 17);
      ctx.lineTo(5, 20);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  function drawBalloons() {
    for (const b of balloons) {
      if (b.powerType) {
        const pulse = 4 + Math.sin(elapsed * 6) * 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.radius * 0.85 + pulse, b.radius + pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + b.radius);
      ctx.lineTo(b.x, b.y + b.radius + 22);
      ctx.stroke();

      const grad = ctx.createRadialGradient(
        b.x - b.radius * 0.35, b.y - b.radius * 0.35, b.radius * 0.15,
        b.x, b.y, b.radius
      );
      grad.addColorStop(0, lighten(b.color));
      grad.addColorStop(1, b.color);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.radius * 0.85, b.radius, 0, 0, Math.PI * 2);
      ctx.fill();

      // knot
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(b.x - 4, b.y + b.radius);
      ctx.lineTo(b.x + 4, b.y + b.radius);
      ctx.lineTo(b.x, b.y + b.radius + 8);
      ctx.closePath();
      ctx.fill();

      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(b.x - b.radius * 0.35, b.y - b.radius * 0.4, b.radius * 0.2, b.radius * 0.3, -0.4, 0, Math.PI * 2);
      ctx.fill();

      if (b.powerType) drawPowerIcon(b.powerType, b.x, b.y, b.radius);
    }
  }

  function drawPowerIcon(type, x, y, radius) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const s = radius * 0.5;

    if (type === 'speed') {
      ctx.beginPath();
      ctx.moveTo(s * 0.2, -s);
      ctx.lineTo(-s * 0.6, s * 0.15);
      ctx.lineTo(0, s * 0.15);
      ctx.lineTo(-s * 0.2, s);
      ctx.lineTo(s * 0.6, -s * 0.15);
      ctx.lineTo(0, -s * 0.15);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'triple') {
      for (const ang of [-0.5, 0, 0.5]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(0, s);
        ctx.lineTo(0, -s);
        ctx.moveTo(0, -s);
        ctx.lineTo(-s * 0.35, -s * 0.35);
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.35, -s * 0.35);
        ctx.stroke();
        ctx.restore();
      }
    } else if (type === 'homing') {
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function lighten(hex) {
    const c = hex.replace('#', '');
    const r = Math.min(255, parseInt(c.substring(0, 2), 16) + 80);
    const g = Math.min(255, parseInt(c.substring(2, 4), 16) + 80);
    const b = Math.min(255, parseInt(c.substring(4, 6), 16) + 80);
    return `rgb(${r},${g},${b})`;
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    ctx.fillStyle = '#1b1f2a';
    ctx.font = 'bold 24px Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Score: ' + score, 20, 36);

    ctx.textAlign = 'right';
    ctx.fillText('Best: ' + highScore, W - 20, 36);

    // lives as hearts
    ctx.textAlign = 'left';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lives ? '#e84855' : 'rgba(27,31,42,0.25)';
      drawHeart(20 + i * 30, 60, 10);
    }

    drawPowerupHUD();
  }

  function drawPowerupHUD() {
    let hy = 90;
    for (const type of POWER_TYPES) {
      const remaining = powerups[type];
      if (remaining <= 0) continue;
      const info = POWER_INFO[type];
      const frac = remaining / POWERUP_DURATION;

      ctx.fillStyle = info.color;
      ctx.beginPath();
      ctx.arc(28, hy + 8, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(27,31,42,0.85)';
      ctx.font = 'bold 13px Segoe UI, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(info.label, 44, hy + 12);

      const barW = 90;
      ctx.fillStyle = 'rgba(27,31,42,0.2)';
      ctx.fillRect(44, hy + 16, barW, 4);
      ctx.fillStyle = info.color;
      ctx.fillRect(44, hy + 16, barW * frac, 4);

      hy += 30;
    }
  }

  function drawTextPopups() {
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Segoe UI, sans-serif';
    for (const t of textPopups) {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHeart(cx, cy, size) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + size * 0.3);
    ctx.bezierCurveTo(cx, cy, cx - size, cy, cx - size, cy + size * 0.3);
    ctx.bezierCurveTo(cx - size, cy + size * 0.7, cx, cy + size, cx, cy + size * 1.2);
    ctx.bezierCurveTo(cx, cy + size, cx + size, cy + size * 0.7, cx + size, cy + size * 0.3);
    ctx.bezierCurveTo(cx + size, cy, cx, cy, cx, cy + size * 0.3);
    ctx.fill();
  }

  function drawOverlay() {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';

    if (state === 'start') {
      ctx.font = 'bold 48px Segoe UI, sans-serif';
      ctx.fillText('🐵 Monkey Balloon Shooter 🎈', W / 2, H / 2 - 80);
      ctx.font = '22px Segoe UI, sans-serif';
      ctx.fillText('Move with Arrow Keys — Shoot with Space', W / 2, H / 2 - 20);
      ctx.fillText('Pop the balloons before they float away!', W / 2, H / 2 + 16);
      ctx.font = '16px Segoe UI, sans-serif';
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('Glowing balloons grant power-ups: Speed, Triple Shot, Homing Arrows', W / 2, H / 2 + 46);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 26px Segoe UI, sans-serif';
      ctx.fillText('Press SPACE to start', W / 2, H / 2 + 100);
      drawCharacterHint(H / 2 + 140);
    } else if (state === 'gameover') {
      ctx.font = 'bold 48px Segoe UI, sans-serif';
      ctx.fillText('Game Over', W / 2, H / 2 - 60);
      ctx.font = '26px Segoe UI, sans-serif';
      ctx.fillText('Score: ' + score, W / 2, H / 2 - 10);
      ctx.fillText('Best: ' + highScore, W / 2, H / 2 + 24);
      ctx.font = 'bold 24px Segoe UI, sans-serif';
      ctx.fillText('Press SPACE to play again', W / 2, H / 2 + 80);
      drawCharacterHint(H / 2 + 120);
    }
  }

  function drawCharacterHint(y) {
    ctx.font = '18px Segoe UI, sans-serif';
    ctx.fillStyle = '#ddb07a';
    ctx.fillText('Character: ' + CHARACTER_NAMES[character] + '  (press C to switch)', W / 2, y);
    ctx.fillStyle = '#fff';
  }

  function draw() {
    drawBackground();
    drawBalloons();
    drawPlayer();
    drawArrows();
    drawParticles();
    drawTextPopups();
    drawHUD();

    if (screenFlash > 0) {
      ctx.fillStyle = `rgba(232, 72, 85, ${screenFlash * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (state !== 'playing') {
      drawOverlay();
    }
  }

  function loop(timestamp) {
    const dt = Math.min(0.033, (timestamp - lastTime) / 1000 || 0);
    lastTime = timestamp;

    if (state === 'playing') {
      update(dt);
    }
    draw();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
