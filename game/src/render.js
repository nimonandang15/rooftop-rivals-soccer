// Everything the eye sees: a rooftop pitch at dusk, floodlights, a city skyline,
// two stands of supporters, the players and the ball, the scoreboard and the
// screens between matches. The renderer only paints the state the world hands
// it; it never moves a player or a ball itself.

import { BALL, CELEBRATION_SECONDS, CROWD, FIELD, MATCH_SECONDS, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The city skyline behind the floodlights: one fixed row of rooftops. */
const SKYLINE = [52, 88, 64, 120, 74, 96, 58, 132, 80, 68, 110, 62, 92, 70, 118, 84, 60, 100, 76, 90, 56, 108, 66, 82, 94, 60, 112, 72, 86, 64];

const SCENE = { x: -46, y: -84, width: 1052, height: 768 };

/** Build a renderer for a canvas; call draw() every frame with the world state. */
export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  let viewWidth = 0;
  let viewHeight = 0;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let devicePixelRatio = 1;
  const particles = [];
  const trail = [];
  let crowdDots = null;

  function resize() {
    devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = window.innerWidth;
    viewHeight = window.innerHeight;
    canvas.width = Math.floor(viewWidth * devicePixelRatio);
    canvas.height = Math.floor(viewHeight * devicePixelRatio);
    canvas.style.width = `${viewWidth}px`;
    canvas.style.height = `${viewHeight}px`;
    scale = Math.min(viewWidth / SCENE.width, viewHeight / SCENE.height);
    offsetX = (viewWidth - SCENE.width * scale) / 2 - SCENE.x * scale;
    offsetY = (viewHeight - SCENE.height * scale) / 2 - SCENE.y * scale;
  }

  function toWorld(screenX, screenY) {
    return { x: (screenX - offsetX) / scale, y: (screenY - offsetY) / scale };
  }

  function worldToScreen(x, y) {
    return { x: x * scale + offsetX, y: y * scale + offsetY };
  }

  function buildCrowd() {
    const dots = [];
    for (let side = 0; side < 2; side += 1) {
      const baseY = side === 0 ? -58 : FIELD.height + 10;
      for (let row = 0; row < CROWD.rows; row += 1) {
        const y = baseY + row * CROWD.gap;
        for (let x = 8; x < FIELD.width - 4; x += 11) {
          const index = dots.length;
          dots.push({
            x,
            y,
            radius: CROWD.dotMin + ((index * 37) % 10) / 10 * (CROWD.dotMax - CROWD.dotMin),
            colour: CROWD.colours[(index * 7 + row * 3) % CROWD.colours.length],
            phase: (index * 0.7) % (Math.PI * 2),
            side,
          });
        }
      }
    }
    return dots;
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function drawSky(now) {
    const sky = context.createLinearGradient(0, 0, 0, viewHeight * 0.55);
    sky.addColorStop(0, '#1b2340');
    sky.addColorStop(0.55, '#3a2b52');
    sky.addColorStop(1, '#7a3b4f');
    context.fillStyle = sky;
    context.fillRect(0, 0, viewWidth, viewHeight);
    // The sun is down; the floodlights own the light now.
    const glow = context.createRadialGradient(viewWidth * 0.5, viewHeight * 0.1, 10, viewWidth * 0.5, viewHeight * 0.1, viewWidth * 0.42);
    glow.addColorStop(0, 'rgba(244, 211, 94, 0.20)');
    glow.addColorStop(1, 'rgba(244, 211, 94, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, viewWidth, viewHeight * 0.6);
    // Rooftops and lit windows along the horizon.
    const horizon = worldToScreen(0, -84).y + SCENE.height * scale * 0.0;
    const baseY = worldToScreen(0, FIELD.margin - 66).y;
    const step = viewWidth / SKYLINE.length;
    for (let i = 0; i < SKYLINE.length; i += 1) {
      const height = SKYLINE[i] * scale * 0.9;
      const x = i * step;
      context.fillStyle = i % 2 === 0 ? '#141a2e' : '#10152a';
      context.fillRect(x, baseY - height, step - 2, height);
      context.fillStyle = 'rgba(244, 211, 94, 0.75)';
      const windows = 2 + (i % 3);
      for (let w = 0; w < windows; w += 1) {
        const wx = x + 4 + ((i * 13 + w * 29) % Math.max(10, step - 10));
        const wy = baseY - height + 8 + ((i * 7 + w * 17) % Math.max(10, height - 16));
        context.fillRect(wx, wy, 3, 4);
      }
    }
    void horizon;
    void now;
  }

  function drawFloodlights() {
    for (const side of [0, 1]) {
      const top = worldToScreen(side === 0 ? 60 : FIELD.width - 60, -70);
      const base = worldToScreen(side === 0 ? 60 : FIELD.width - 60, FIELD.margin - 8);
      context.strokeStyle = '#0d1120';
      context.lineWidth = 5 * scale;
      context.beginPath();
      context.moveTo(base.x, base.y);
      context.lineTo(top.x, top.y);
      context.stroke();
      context.fillStyle = '#f4d35e';
      context.beginPath();
      context.arc(top.x, top.y, 9 * scale, 0, Math.PI * 2);
      context.fill();
      const cone = context.createLinearGradient(top.x, top.y, top.x, base.y + 260 * scale);
      cone.addColorStop(0, 'rgba(244, 211, 94, 0.16)');
      cone.addColorStop(1, 'rgba(244, 211, 94, 0)');
      context.fillStyle = cone;
      context.beginPath();
      context.moveTo(top.x - 8 * scale, top.y);
      context.lineTo(top.x + 8 * scale, top.y);
      context.lineTo(top.x + 190 * scale, base.y + 260 * scale);
      context.lineTo(top.x - 190 * scale, base.y + 260 * scale);
      context.closePath();
      context.fill();
    }
  }

  function drawPitch() {
    const left = FIELD.margin;
    const top = FIELD.margin;
    const right = FIELD.width - FIELD.margin;
    const bottom = FIELD.height - FIELD.margin;
    const width = right - left;
    const height = bottom - top;
    // Mowing stripes: six bands, two greens, cut across the pitch.
    for (let i = 0; i < 6; i += 1) {
      context.fillStyle = i % 2 === 0 ? '#2e8b4a' : '#2a7d43';
      context.fillRect(left + (width / 6) * i, top, width / 6 + 1, height);
    }
    context.strokeStyle = 'rgba(244, 241, 230, 0.9)';
    context.lineWidth = FIELD.lineWidth;
    context.strokeRect(left, top, width, height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(FIELD.width / 2, top);
    context.lineTo(FIELD.width / 2, bottom);
    context.stroke();
    context.beginPath();
    context.arc(FIELD.width / 2, FIELD.height / 2, 62, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = 'rgba(244, 241, 230, 0.9)';
    context.beginPath();
    context.arc(FIELD.width / 2, FIELD.height / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, goal areas and arcs, both ends.
    for (const end of [0, 1]) {
      const x0 = end === 0 ? left : right;
      const dir = end === 0 ? 1 : -1;
      context.strokeRect(x0, FIELD.height / 2 - 130, 118 * dir, 260);
      context.strokeRect(x0, FIELD.height / 2 - 82, 58 * dir, 164);
      context.beginPath();
      context.arc(x0 + 118 * dir, FIELD.height / 2, 62, end === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, end === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      context.stroke();
      context.fillStyle = 'rgba(244, 241, 230, 0.9)';
      context.beginPath();
      context.arc(x0 + 82 * dir, FIELD.height / 2, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Corner arcs.
    for (const cx of [left, right]) {
      for (const cy of [top, bottom]) {
        context.beginPath();
        context.arc(cx, cy, 16, cx === left ? 0 : Math.PI / 2, cy === top ? Math.PI / 2 : Math.PI);
        context.stroke();
      }
    }
    // The goals: white posts and a net that hangs behind the line.
    for (const end of [0, 1]) {
      const x0 = end === 0 ? left : right;
      const dir = end === 0 ? -1 : 1;
      const gx = x0 + dir * FIELD.goalDepth;
      context.fillStyle = 'rgba(244, 241, 230, 0.14)';
      context.fillRect(Math.min(x0, gx), FIELD.height / 2 - FIELD.goalWidth / 2, FIELD.goalDepth, FIELD.goalWidth);
      context.strokeStyle = 'rgba(244, 241, 230, 0.5)';
      context.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        context.beginPath();
        context.moveTo(x0 + (dir * FIELD.goalDepth * i) / 4, FIELD.height / 2 - FIELD.goalWidth / 2);
        context.lineTo(x0 + (dir * FIELD.goalDepth * i) / 4, FIELD.height / 2 + FIELD.goalWidth / 2);
        context.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        context.beginPath();
        context.moveTo(Math.min(x0, gx), FIELD.height / 2 - FIELD.goalWidth / 2 + (FIELD.goalWidth * i) / 6);
        context.lineTo(Math.max(x0, gx), FIELD.height / 2 - FIELD.goalWidth / 2 + (FIELD.goalWidth * i) / 6);
        context.stroke();
      }
      context.fillStyle = '#f4f1e6';
      context.fillRect(x0 - 3, FIELD.height / 2 - FIELD.goalWidth / 2 - 3, 6, 6);
      context.fillRect(x0 - 3, FIELD.height / 2 + FIELD.goalWidth / 2 - 3, 6, 6);
    }
  }

  function drawCrowd(state, now) {
    if (!crowdDots) crowdDots = buildCrowd();
    const energy = state.crowd;
    for (const dot of crowdDots) {
      const jump = energy * (4 + Math.sin(now * 6 + dot.phase) * 5);
      const y = dot.y - Math.max(0, jump) * (dot.side === 0 ? 1 : 1);
      context.fillStyle = dot.colour;
      context.beginPath();
      context.arc(dot.x, y, dot.radius, 0, Math.PI * 2);
      context.fill();
    }
    // The stand's edge: a low wall and a strip of advertising light.
    context.fillStyle = '#1c2338';
    context.fillRect(0, FIELD.margin - 14, FIELD.width, 8);
    context.fillRect(0, FIELD.height - FIELD.margin + 6, FIELD.width, 8);
    context.fillStyle = 'rgba(244, 211, 94, 0.85)';
    context.font = `bold ${Math.max(9, 11 * scale)}px sans-serif`;
    context.textAlign = 'center';
    context.fillText('ROOFTOP RIVALS  ·  MAKE.FUN  ·  5-A-SIDE UNDER THE LIGHTS', FIELD.width / 2, FIELD.height - FIELD.margin + 4);
  }

  function drawPlayers(state, now, screen) {
    const controlled = state.players[state.controlled];
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of ordered) {
      const team = TEAMS[player.team];
      const isControlled = player === controlled && screen === SCREEN_PLAY;
      // Shadow.
      context.fillStyle = 'rgba(0, 0, 0, 0.3)';
      context.beginPath();
      context.ellipse(player.x, player.y + PLAYER.radius * 0.75, PLAYER.radius * 0.95, PLAYER.radius * 0.42, 0, 0, Math.PI * 2);
      context.fill();
      // The ring that says "this one is yours".
      if (isControlled) {
        const pulse = 1 + Math.sin(now * 5) * 0.12;
        context.strokeStyle = '#f4d35e';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, (PLAYER.radius + 6) * pulse, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#f4d35e';
        context.beginPath();
        context.moveTo(player.x, player.y - PLAYER.radius - 16);
        context.lineTo(player.x - 6, player.y - PLAYER.radius - 26);
        context.lineTo(player.x + 6, player.y - PLAYER.radius - 26);
        context.closePath();
        context.fill();
      }
      // Body: the shirt, the number, a nose for the running direction.
      context.fillStyle = team.shirt;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.shirtDark;
      context.lineWidth = 2;
      context.stroke();
      context.fillStyle = team.shorts;
      context.beginPath();
      context.arc(player.x, player.y + PLAYER.radius * 0.55, PLAYER.radius * 0.55, 0, Math.PI);
      context.fill();
      context.strokeStyle = 'rgba(244, 241, 230, 0.9)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.lineTo(player.x + Math.cos(player.facing) * (PLAYER.radius + 3), player.y + Math.sin(player.facing) * (PLAYER.radius + 3));
      context.stroke();
      context.fillStyle = '#ffffff';
      context.font = `bold ${Math.max(9, 12 * scale)}px sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(String(player.number), player.x, player.y - 1);
      context.textBaseline = 'alphabetic';
      // A tackler mid-lunge stretches out.
      if (player.tackleTimer > 0) {
        context.strokeStyle = 'rgba(244, 241, 230, 0.7)';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(player.x, player.y);
        context.lineTo(player.x + player.tackleX * 22, player.y + player.tackleY * 22);
        context.stroke();
      }
      // Low stamina shows as a fading ring under the shirt.
      if (player.stamina < 30) {
        context.strokeStyle = 'rgba(239, 71, 111, 0.8)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * player.stamina) / 100);
        context.stroke();
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    trail.push({ x: ball.x, y: ball.y - ball.z, speed: Math.hypot(ball.vx, ball.vy) });
    if (trail.length > 14) trail.shift();
    for (let i = 0; i < trail.length; i += 1) {
      const point = trail[i];
      if (point.speed < 260) continue;
      context.strokeStyle = `rgba(244, 241, 230, ${0.05 + (i / trail.length) * 0.22})`;
      context.lineWidth = 2 + (i / trail.length) * 3;
      context.beginPath();
      context.moveTo(point.x, point.y);
      context.lineTo(trail[Math.min(i + 1, trail.length - 1)].x, trail[Math.min(i + 1, trail.length - 1)].y);
      context.stroke();
    }
    // The shadow stays on the grass; the ball climbs above it on a shot.
    const heightScale = 1 - Math.min(ball.z / (BALL.liftMax * 2), 0.45);
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + BALL.radius * 0.8, BALL.radius * heightScale, BALL.radius * 0.45 * heightScale, 0, 0, Math.PI * 2);
    context.fill();
    const by = ball.y - ball.z;
    context.fillStyle = '#f4f1e6';
    context.beginPath();
    context.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#20242e';
    context.lineWidth = 1.2;
    context.stroke();
    context.fillStyle = '#20242e';
    context.beginPath();
    context.arc(ball.x, by, 2.6, 0, Math.PI * 2);
    context.fill();
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 + 0.5;
      context.beginPath();
      context.arc(ball.x + Math.cos(angle) * 5.4, by + Math.sin(angle) * 5.4, 1.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function spawnConfetti(x, y, count, colours) {
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: x + (Math.random() - 0.5) * 120,
        y: y + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 260,
        vy: -Math.random() * 320 - 60,
        size: 3 + Math.random() * 5,
        colour: colours[Math.floor(Math.random() * colours.length)],
        life: 1.6 + Math.random() * 0.8,
        spin: (Math.random() - 0.5) * 12,
        angle: Math.random() * Math.PI * 2,
      });
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      context.save();
      context.globalAlpha = Math.min(1, p.life);
      context.translate(p.x, p.y);
      context.rotate(p.angle);
      context.fillStyle = p.colour;
      context.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      context.restore();
    }
  }

  function formatClock(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const width = 420;
    const height = 66;
    const x = FIELD.width / 2 - width / 2;
    const y = -76;
    context.fillStyle = 'rgba(12, 18, 32, 0.88)';
    roundRect(x, y, width, height, 12);
    context.fill();
    context.strokeStyle = 'rgba(244, 211, 94, 0.9)';
    context.lineWidth = 2;
    context.stroke();
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = 'rgba(244, 241, 230, 0.75)';
    context.font = `${Math.max(9, 12 * scale)}px sans-serif`;
    context.fillText('ROOFTOP RIVALS', x + width / 2, y + 13);
    context.font = `bold ${Math.max(13, 22 * scale)}px sans-serif`;
    context.fillStyle = TEAMS[0].shirt;
    context.fillText('FOXES', x + 78, y + 36);
    context.fillStyle = '#f4f1e6';
    context.font = `bold ${Math.max(16, 28 * scale)}px sans-serif`;
    context.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + width / 2, y + 37);
    context.fillStyle = TEAMS[1].shirt;
    context.font = `bold ${Math.max(13, 22 * scale)}px sans-serif`;
    context.fillText('GULLS', x + width - 78, y + 36);
    context.fillStyle = '#f4d35e';
    context.font = `bold ${Math.max(11, 17 * scale)}px sans-serif`;
    context.fillText(formatClock(state.clock), x + width / 2, y + 58);
    context.textBaseline = 'alphabetic';
  }

  function drawHud(state, ui, now) {
    drawScoreboard(state);
    // Stamina of the player you are running, bottom left.
    const controlled = state.players[state.controlled];
    const bx = 8;
    const by = FIELD.height + 52;
    context.fillStyle = 'rgba(12, 18, 32, 0.8)';
    roundRect(bx - 8, by - 18, 210, 34, 8);
    context.fill();
    context.fillStyle = 'rgba(244, 241, 230, 0.8)';
    context.font = `bold ${Math.max(9, 12 * scale)}px sans-serif`;
    context.textAlign = 'left';
    context.fillText(`YOU · #${controlled.number} ${controlled.roleName}`, bx, by - 4);
    context.fillStyle = '#20242e';
    context.fillRect(bx, by + 2, 180, 8);
    const staminaColour = controlled.stamina < 30 ? '#ef476f' : controlled.stamina < 60 ? '#f4d35e' : '#7fb069';
    context.fillStyle = staminaColour;
    context.fillRect(bx, by + 2, 180 * (controlled.stamina / 100), 8);
    // The shot meter, riding over the shooter while the shot charges.
    if (ui.charge > 0 && state.ball.carrier === state.controlled) {
      const px = controlled.x - 34;
      const py = controlled.y - PLAYER.radius - 34;
      context.fillStyle = 'rgba(12, 18, 32, 0.85)';
      roundRect(px - 2, py - 2, 72, 12, 6);
      context.fill();
      context.fillStyle = ui.charge > 0.66 ? '#ef476f' : '#f4d35e';
      context.fillRect(px, py, 68 * ui.charge, 8);
    }
    // The aim line: where a mouse pass or shot would go.
    if (ui.aim && state.ball.carrier === state.controlled) {
      context.strokeStyle = 'rgba(244, 211, 94, 0.55)';
      context.lineWidth = 2;
      context.setLineDash([6, 6]);
      context.beginPath();
      context.moveTo(controlled.x, controlled.y);
      context.lineTo(ui.aim.x, ui.aim.y);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = 'rgba(244, 211, 94, 0.8)';
      context.beginPath();
      context.arc(ui.aim.x, ui.aim.y, 4, 0, Math.PI * 2);
      context.fill();
    }
    // A quiet hint, bottom right, while the match is young.
    if (state.clock > MATCH_SECONDS - 14) {
      context.fillStyle = 'rgba(244, 241, 230, 0.75)';
      context.font = `${Math.max(9, 12 * scale)}px sans-serif`;
      context.textAlign = 'right';
      context.fillText('WASD move · SHIFT sprint · X / click pass · hold SPACE shoot · Q switch · P pause', FIELD.width - 8, FIELD.height + 48);
      context.textAlign = 'left';
    }
    if (ui.muted) {
      context.fillStyle = 'rgba(244, 241, 230, 0.75)';
      context.font = `${Math.max(9, 12 * scale)}px sans-serif`;
      context.textAlign = 'right';
      context.fillText('MUTED (M)', FIELD.width - 8, -58);
      context.textAlign = 'left';
    }
    void now;
  }

  function drawBanner(state) {
    if (!state.banner || state.bannerTimer <= 0) return;
    const progress = 1 - state.bannerTimer / CELEBRATION_SECONDS;
    const pop = progress < 0.18 ? 0.6 + (progress / 0.18) * 0.4 : 1;
    context.save();
    context.translate(FIELD.width / 2, FIELD.height / 2 - 40);
    context.scale(pop, pop);
    context.globalAlpha = Math.min(1, state.bannerTimer);
    context.font = `bold ${Math.max(40, 84 * scale)}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 10;
    context.strokeStyle = 'rgba(12, 18, 32, 0.9)';
    context.strokeText(state.banner, 0, 0);
    context.fillStyle = '#f4d35e';
    context.fillText(state.banner, 0, 0);
    context.textBaseline = 'alphabetic';
    context.restore();
  }

  function overlayPanel(x, y, width, height) {
    context.fillStyle = 'rgba(10, 14, 26, 0.82)';
    roundRect(x, y, width, height, 18);
    context.fill();
    context.strokeStyle = 'rgba(244, 211, 94, 0.7)';
    context.lineWidth = 2;
    context.stroke();
  }

  function drawTitle(state, ui) {
    context.fillStyle = 'rgba(10, 14, 26, 0.55)';
    context.fillRect(0, -84, FIELD.width, FIELD.height + 168);
    const panelW = 640;
    const panelH = 470;
    overlayPanel(FIELD.width / 2 - panelW / 2, FIELD.height / 2 - panelH / 2 - 20, panelW, panelH);
    const cx = FIELD.width / 2;
    const top = FIELD.height / 2 - panelH / 2 - 20;
    context.textAlign = 'center';
    context.fillStyle = '#f4d35e';
    context.font = `bold ${Math.max(18, 26 * scale)}px sans-serif`;
    context.fillText('5-A-SIDE UNDER THE FLOODLIGHTS', cx, top + 52);
    context.fillStyle = '#f4f1e6';
    context.font = `bold ${Math.max(34, 58 * scale)}px sans-serif`;
    context.fillText('ROOFTOP', cx, top + 118);
    context.fillText('RIVALS', cx, top + 178);
    context.fillStyle = TEAMS[0].shirt;
    context.font = `bold ${Math.max(15, 24 * scale)}px sans-serif`;
    context.fillText('FOXES', cx - 150, top + 232);
    context.fillStyle = '#f4f1e6';
    context.fillText('vs', cx, top + 232);
    context.fillStyle = TEAMS[1].shirt;
    context.fillText('GULLS', cx + 150, top + 232);
    context.fillStyle = 'rgba(244, 241, 230, 0.85)';
    context.font = `${Math.max(11, 16 * scale)}px sans-serif`;
    context.fillText('Two minutes. One rooftop. First to the final whistle wins.', cx, top + 272);
    context.fillText('WASD / arrows — move     SHIFT — sprint     X / click — pass', cx, top + 308);
    context.fillText('Hold SPACE — charge a shot     C — tackle     Q — switch player', cx, top + 332);
    context.fillText('P — pause     M — mute     R — restart', cx, top + 356);
    if (ui.best) {
      context.fillStyle = '#f4d35e';
      context.font = `bold ${Math.max(11, 15 * scale)}px sans-serif`;
      context.fillText(ui.best, cx, top + 392);
    }
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) {
      context.fillStyle = '#f4f1e6';
      context.font = `bold ${Math.max(13, 20 * scale)}px sans-serif`;
      context.fillText('PRESS SPACE OR CLICK TO KICK OFF', cx, top + 432);
    }
  }

  function drawPaused() {
    context.fillStyle = 'rgba(10, 14, 26, 0.6)';
    context.fillRect(0, -84, FIELD.width, FIELD.height + 168);
    context.textAlign = 'center';
    context.fillStyle = '#f4f1e6';
    context.font = `bold ${Math.max(30, 52 * scale)}px sans-serif`;
    context.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    context.fillStyle = 'rgba(244, 241, 230, 0.8)';
    context.font = `${Math.max(12, 18 * scale)}px sans-serif`;
    context.fillText('P to resume · R to restart · M to mute', FIELD.width / 2, FIELD.height / 2 + 32);
  }

  function drawFullTime(state, ui) {
    context.fillStyle = 'rgba(10, 14, 26, 0.6)';
    context.fillRect(0, -84, FIELD.width, FIELD.height + 168);
    const panelW = 560;
    const panelH = 380;
    overlayPanel(FIELD.width / 2 - panelW / 2, FIELD.height / 2 - panelH / 2, panelW, panelH);
    const cx = FIELD.width / 2;
    const top = FIELD.height / 2 - panelH / 2;
    context.textAlign = 'center';
    context.fillStyle = '#f4d35e';
    context.font = `bold ${Math.max(26, 44 * scale)}px sans-serif`;
    context.fillText('FULL TIME', cx, top + 62);
    context.fillStyle = '#f4f1e6';
    context.font = `bold ${Math.max(24, 40 * scale)}px sans-serif`;
    context.fillText(`FOXES  ${state.score[0]} – ${state.score[1]}  GULLS`, cx, top + 122);
    context.fillStyle = 'rgba(244, 241, 230, 0.85)';
    context.font = `${Math.max(11, 16 * scale)}px sans-serif`;
    if (state.goals.length === 0) {
      context.fillText('No goals — a goalless rooftop derby.', cx, top + 168);
    } else {
      state.goals.forEach((goal, i) => {
        const team = TEAMS[goal.team];
        context.fillStyle = team.shirt;
        context.fillText(`${goal.minute}'  ${team.name}  ${goal.score[0]}–${goal.score[1]}`, cx, top + 168 + i * 26);
      });
    }
    if (ui.best) {
      context.fillStyle = '#f4d35e';
      context.font = `bold ${Math.max(11, 15 * scale)}px sans-serif`;
      context.fillText(ui.best, cx, top + 300);
    }
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) {
      context.fillStyle = '#f4f1e6';
      context.font = `bold ${Math.max(12, 18 * scale)}px sans-serif`;
      context.fillText('PRESS R TO PLAY AGAIN', cx, top + 340);
    }
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    resize,
    toWorld,
    burst(x, y) {
      spawnConfetti(x, y, 90, ['#e8632c', '#1fa8a0', '#f4d35e', '#ef476f', '#f4f1e6']);
    },
    /** Paint one frame: the world, the crowd, the scoreboard, and the screen on top. */
    draw(state, screen, ui, now, dt) {
      context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      context.clearRect(0, 0, viewWidth, viewHeight);
      drawSky(now);
      context.save();
      context.translate(offsetX, offsetY);
      context.scale(scale, scale);
      drawFloodlights();
      drawPitch();
      drawCrowd(state, now);
      drawPlayers(state, now, screen);
      drawBall(state);
      drawParticles(dt);
      drawBanner(state);
      if (screen === SCREEN_TITLE) drawTitle(state, ui);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawFullTime(state, ui);
      drawHud(state, ui, now);
      context.restore();
    },
  };
}
