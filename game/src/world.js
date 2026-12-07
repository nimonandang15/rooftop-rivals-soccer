// The match itself: ten players, one ball, a clock and a scoreboard, with no
// drawing and no sound in here at all. main.js feeds it the human's input each
// frame and reads back the state to paint, and the sounds to play come back as
// events. Everything an AI player does — pressing, passing, shooting, diving —
// is decided here from the same numbers a human player sees.

import { AI, BALL, FIELD, MATCH_SECONDS, CELEBRATION_SECONDS, KICKOFF_SECONDS, PLAYER, ROLES, SHIRT_NUMBERS, STEP, TEAMS } from './config.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

export const EVENT_GOAL = 'goal';
export const EVENT_KICKOFF = 'kickoff';
export const EVENT_WHISTLE = 'whistle';
export const EVENT_SHOOT = 'shoot';
export const EVENT_PASS = 'pass';
export const EVENT_TACKLE = 'tackle';
export const EVENT_SAVE = 'save';
export const EVENT_FULLTIME = 'fulltime';

const LEFT = FIELD.margin;
const RIGHT = FIELD.width - FIELD.margin;
const TOP = FIELD.margin;
const BOTTOM = FIELD.height - FIELD.margin;
const CENTRE_X = FIELD.width / 2;
const CENTRE_Y = FIELD.height / 2;
const MOUTH_TOP = CENTRE_Y - FIELD.goalWidth / 2;
const MOUTH_BOTTOM = CENTRE_Y + FIELD.goalWidth / 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a role lines up for a kick-off, before the whistle. */
function formationSpot(team, roleIndex) {
  const dir = TEAMS[team].attackDir;
  const home = dir === 1 ? LEFT : RIGHT;
  const spots = [
    { x: home + dir * 34, y: CENTRE_Y },
    { x: home + dir * 190, y: CENTRE_Y - 40 },
    { x: home + dir * 330, y: CENTRE_Y + 110 },
    { x: home + dir * 430, y: CENTRE_Y - 110 },
    { x: home + dir * 430, y: CENTRE_Y + 60 },
  ];
  const spot = spots[roleIndex];
  return { x: spot.x, y: spot.y };
}

/** Build a fresh match: teams on the pitch, ball on the spot, clock at 2:00. */
export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let role = 0; role < 5; role += 1) {
      const spot = formationSpot(team, role);
      players.push({
        team,
        role,
        roleName: ROLES[role],
        number: SHIRT_NUMBERS[role],
        x: spot.x,
        y: spot.y,
        homeX: spot.x,
        homeY: spot.y,
        vx: 0,
        vy: 0,
        facing: TEAMS[team].attackDir,
        stamina: PLAYER.staminaMax,
        sprinting: false,
        tackleCooldown: 0,
        aiCooldown: 0,
        tackleTimer: 0,
        tackleX: 0,
        tackleY: 0,
        stumble: 0,
        hasBall: false,
        speed: 0,
      });
    }
  }

  const state = {
    players,
    ball: { x: CENTRE_X, y: CENTRE_Y, z: 0, vz: 0, vx: 0, vy: 0, carrier: -1, lastTouch: 0 },
    passTarget: -1,
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_SECONDS,
    kickingTeam: 0,
    controlled: 3,
    goals: [],
    crowd: 0.35,
    banner: '',
    bannerTimer: 0,
    shotPower: 0,
    events: [],
    seed: 0,
  };

  function pushEvent(type, data = {}) {
    state.events.push({ type, ...data });
  }

  function teamOf(playerIndex) {
    return players[playerIndex].team;
  }

  function goalLineX(team) {
    // The line team `team` attacks: team 0 attacks the right-hand goal.
    return team === 0 ? RIGHT : LEFT;
  }

  function goalCentre(team) {
    return { x: goalLineX(team), y: CENTRE_Y };
  }

  /** Put everyone back on their spots and hand the ball to the kicking team. */
  function resetKickoff(kickingTeam) {
    state.kickingTeam = kickingTeam;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = KICKOFF_SECONDS;
    for (const player of players) {
      const spot = formationSpot(player.team, player.role);
      player.x = spot.x;
      player.y = spot.y;
      player.homeX = spot.x;
      player.homeY = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.tackleCooldown = 0;
      player.tackleTimer = 0;
      player.stumble = 0;
      player.hasBall = false;
    }
    const forward = players.find((p) => p.team === kickingTeam && p.roleName === 'FW');
    forward.x = CENTRE_X - TEAMS[kickingTeam].attackDir * 26;
    forward.y = CENTRE_Y;
    state.ball.x = CENTRE_X;
    state.ball.y = CENTRE_Y;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.carrier = players.indexOf(forward);
    state.ball.lastTouch = kickingTeam;
    forward.hasBall = true;
    state.controlled = players.indexOf(forward);
    pushEvent(EVENT_KICKOFF, { team: kickingTeam });
  }

  /** The human's player: the Foxes outfielder nearest the ball, re-picked on turnovers. */
  function pickControlled() {
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      if (player.team !== 0 || player.roleName === 'GK') continue;
      const d = distance(player.x, player.y, state.ball.x, state.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    if (best >= 0) state.controlled = best;
  }

  function tiredFactor(player) {
    return player.stamina < 30 ? PLAYER.tiredSpeedFactor : 1;
  }

  /** Move one player toward a target point at up to `speed`, with acceleration. */
  function steer(player, targetX, targetY, speed, dt) {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      player.vx *= Math.max(0, 1 - 8 * dt);
      player.vy *= Math.max(0, 1 - 8 * dt);
      return;
    }
    const wantX = (dx / d) * speed;
    const wantY = (dy / d) * speed;
    player.vx += (wantX - player.vx) * Math.min(1, PLAYER.turnRate * dt);
    player.vy += (wantY - player.vy) * Math.min(1, PLAYER.turnRate * dt);
    if (Math.abs(player.vx) + Math.abs(player.vy) > 4) {
      player.facing = Math.atan2(player.vy, player.vx);
    }
  }

  function movePlayer(player, dt) {
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = clamp(player.x, LEFT - 14, RIGHT + 14);
    player.y = clamp(player.y, TOP - 14, BOTTOM + 14);
    player.speed = Math.hypot(player.vx, player.vy);
  }

  /** Keep bodies apart: two players never share the same spot. */
  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function ballSpeed() {
    return Math.hypot(state.ball.vx, state.ball.vy);
  }

  /** Give the ball to a player: it rides just ahead of their run from now on. */
  function giveBall(playerIndex) {
    const previous = state.ball.carrier;
    if (previous >= 0) players[previous].hasBall = false;
    state.ball.carrier = playerIndex;
    state.ball.lastTouch = players[playerIndex].team;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.passTarget = -1;
    players[playerIndex].hasBall = true;
  }

  /** A loose ball near a player at a catchable speed is trapped and kept. */
  function tryTrap() {
    if (state.ball.carrier >= 0 || state.ball.z > 14) return;
    const speed = ballSpeed();
    if (speed > 400) return;
    let best = -1;
    let bestDistance = PLAYER.trapRadius;
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      const d = distance(player.x, player.y, state.ball.x, state.ball.y);
      const reach = player.roleName === 'GK' ? PLAYER.trapRadius + 12 : PLAYER.trapRadius;
      if (d < reach && d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    if (best < 0) return;
    const catcher = players[best];
    if (catcher.roleName === 'GK' && speed > 260) pushEvent(EVENT_SAVE, { team: catcher.team });
    giveBall(best);
    if (catcher.team === 0) pickControlled();
  }

  function passBall(fromIndex, aimX, aimY) {
    const from = players[fromIndex];
    let best = -1;
    let bestScore = -Infinity;
    const aimLength = Math.hypot(aimX - from.x, aimY - from.y) || 1;
    const aimDirX = (aimX - from.x) / aimLength;
    const aimDirY = (aimY - from.y) / aimLength;
    for (let i = 0; i < players.length; i += 1) {
      if (i === fromIndex) continue;
      const mate = players[i];
      if (mate.team !== from.team || mate.roleName === 'GK') continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 || d > 520) continue;
      const alignment = (dx / d) * aimDirX + (dy / d) * aimDirY;
      if (alignment < -0.25) continue;
      let nearestFoe = Infinity;
      for (const foe of players) {
        if (foe.team === from.team) continue;
        nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
      }
      const forward = ((mate.x - from.x) * TEAMS[from.team].attackDir) / 420;
      const score = alignment * 2 + clamp(nearestFoe / 160, 0, 1) + forward - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) {
      for (let i = 0; i < players.length; i += 1) {
        const mate = players[i];
        if (mate.team === from.team && i !== fromIndex && mate.roleName !== 'GK') {
          best = i;
          break;
        }
      }
    }
    if (best < 0) return;
    const mate = players[best];
    state.passTarget = best;
    const leadX = mate.x + mate.vx * BALL.passLead;
    const leadY = mate.y + mate.vy * BALL.passLead;
    const dx = leadX - state.ball.x;
    const dy = leadY - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.carrier = -1;
    from.hasBall = false;
    state.ball.vx = (dx / d) * BALL.passSpeed;
    state.ball.vy = (dy / d) * BALL.passSpeed;
    state.ball.lastTouch = from.team;
    pushEvent(EVENT_PASS, { team: from.team, to: mate.number });
  }

  function shootBall(fromIndex, power, aimX, aimY) {
    const from = players[fromIndex];
    const target = goalCentre(from.team);
    const tx = aimX !== undefined ? aimX : target.x;
    // A shot is never perfectly placed: the harder the strike, the wider it can stray.
    const ty = aimY !== undefined ? aimY : target.y + random.range(-70, 70) * (0.5 + power * 0.5);
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const tired = from.stamina < 30 ? PLAYER.tiredShotFactor : 1;
    const speed = (BALL.shotSpeedMin + (BALL.shotSpeedMax - BALL.shotSpeedMin) * clamp(power, 0.15, 1)) * tired;
    state.ball.carrier = -1;
    from.hasBall = false;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.vz = BALL.liftMax * 0.55 * power + random.range(0, 12);
    state.ball.lastTouch = from.team;
    state.crowd = Math.min(1, state.crowd + 0.25);
    pushEvent(EVENT_SHOOT, { team: from.team, power });
  }

  /** A defender's lunge: a burst at the carrier that can knock the ball loose. */
  function tackle(fromIndex) {
    const from = players[fromIndex];
    if (from.tackleCooldown > 0 || from.stumble > 0) return;
    from.tackleCooldown = AI.tackleCooldown;
    from.tackleTimer = 0.22;
    const carrierIndex = state.ball.carrier;
    if (carrierIndex < 0) return;
    const carrier = players[carrierIndex];
    if (carrier.team === from.team) return;
    const d = distance(from.x, from.y, carrier.x, carrier.y);
    if (d > AI.tackleRadius + 14) return;
    from.tackleX = carrier.x - from.x;
    from.tackleY = carrier.y - from.y;
    const length = Math.hypot(from.tackleX, from.tackleY) || 1;
    from.tackleX /= length;
    from.tackleY /= length;
    pushEvent(EVENT_TACKLE, { team: from.team });
    if (random.next() < 0.55) {
      const angle = Math.atan2(from.tackleY, from.tackleX) + random.range(-0.5, 0.5);
      state.ball.carrier = -1;
      carrier.hasBall = false;
      state.ball.vx = Math.cos(angle) * 300;
      state.ball.vy = Math.sin(angle) * 300;
      state.ball.lastTouch = from.team;
      carrier.stumble = 0.45;
    }
  }

  /** Where a player with no ball should be: their spot, pulled toward the play. */
  function anchorFor(player) {
    const ballBias = (state.ball.x - CENTRE_X) / (FIELD.width / 2);
    const shift = player.team === state.ball.lastTouch ? 0.34 : 0.22;
    const home = formationSpot(player.team, player.role);
    let x = home.x + ballBias * 150 * shift * 3;
    let y = home.y + (state.ball.y - CENTRE_Y) * 0.28;
    if (player.roleName === 'GK') {
      // The line this keeper defends is the one the other team attacks.
      const defended = goalLineX(1 - player.team) === LEFT ? LEFT + AI.keeperLine : RIGHT - AI.keeperLine;
      x = defended + (state.ball.x - defended) * 0.12;
      y = CENTRE_Y + (state.ball.y - CENTRE_Y) * 0.6;
      y = clamp(y, MOUTH_TOP - 40, MOUTH_BOTTOM + 40);
    }
    return { x: clamp(x, LEFT + 10, RIGHT - 10), y: clamp(y, TOP + 10, BOTTOM - 10) };
  }

  /** One AI brain per player: press, cover, support, dribble, pass or shoot. */
  function aiDrive(player, index, dt) {
    const ball = state.ball;
    const myTeam = player.team;
    const foeTeam = 1 - myTeam;
    const carrierIndex = ball.carrier;
    const weHaveIt = carrierIndex >= 0 && players[carrierIndex].team === myTeam;
    const theyHaveIt = carrierIndex >= 0 && players[carrierIndex].team === foeTeam;
    const speed = PLAYER.maxSpeed * tiredFactor(player) * (player.stumble > 0 ? 0.4 : 1);
    const anchor = anchorFor(player);

    if (player.roleName === 'GK') {
      if (carrierIndex >= 0 && players[carrierIndex].team === foeTeam) {
        const carrier = players[carrierIndex];
        const distToGoal = Math.abs(goalLineX(foeTeam) - carrier.x);
        // Only point-blank: charging out from further leaves an empty net behind.
        if (distToGoal < 70 && player.tackleCooldown <= 0) {
          // A dribbler walking it in gets charged: smother the ball at their feet.
          steer(player, carrier.x - TEAMS[foeTeam].attackDir * 12, carrier.y, AI.keeperDiveSpeed * 0.72, dt);
          if (distance(player.x, player.y, carrier.x, carrier.y) < 28) {
            player.tackleCooldown = 0.8;
            if (random.next() < 0.55) {
              const angle = random.range(0, Math.PI * 2);
              state.ball.carrier = -1;
              carrier.hasBall = false;
              state.ball.vx = Math.cos(angle) * 260;
              state.ball.vy = Math.sin(angle) * 260;
              state.ball.lastTouch = myTeam;
              carrier.stumble = 0.4;
              pushEvent(EVENT_SAVE, { team: myTeam });
            }
          }
          return;
        }
      }
      if (ball.carrier < 0 && ballSpeed() > 380) {
        // A loose ball flying at the goal: burst toward where it will cross.
        const headingAtGoal = myTeam === 0 ? ball.vx < 0 : ball.vx > 0;
        if (headingAtGoal) {
          const timeToLine = Math.abs((goalLineX(foeTeam) - ball.x) / (ball.vx || 1));
          const crossY = ball.y + ball.vy * clamp(timeToLine, 0, 1.2);
          steer(player, player.x, clamp(crossY, MOUTH_TOP - 30, MOUTH_BOTTOM + 30), AI.keeperDiveSpeed, dt);
          return;
        }
      }
      if (weHaveIt && carrierIndex === index) {
        // The keeper has it: roll it out to the defender, never hoof it blindly.
        passBall(index, anchor.x, anchor.y);
        return;
      }
      steer(player, anchor.x, anchor.y, PLAYER.maxSpeed * 0.7, dt);
      return;
    }

    if (carrierIndex === index) {
      const goal = goalCentre(myTeam);
      const distGoal = distance(player.x, player.y, goal.x, goal.y);
      const angleToGoal = Math.atan2(goal.y - player.y, goal.x - player.x);
      const facingDiff = Math.abs(((angleToGoal - player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      let nearestFoe = Infinity;
      for (const foe of players) {
        if (foe.team !== myTeam) nearestFoe = Math.min(nearestFoe, distance(player.x, player.y, foe.x, foe.y));
      }
      // A player does not decide every frame: they size up the shot or the pass,
      // then commit, and the next decision comes half a second later.
      if (player.aiCooldown <= 0) {
        const shootChance = player.roleName === 'FW' ? 0.5 : player.roleName === 'MF' ? 0.28 : 0.1;
        if (distGoal < AI.shootRange && facingDiff < AI.shootAngle && random.next() < shootChance) {
          shootBall(index, random.range(0.6, 1), undefined, undefined);
          player.aiCooldown = random.range(0.5, 0.9);
          return;
        }
        if (nearestFoe < AI.passPressure && random.next() < 0.55) {
          passBall(index, goal.x, goal.y);
          player.aiCooldown = random.range(0.5, 0.9);
          return;
        }
        player.aiCooldown = random.range(0.25, 0.5);
      }
      const weave = Math.sin((state.clock * 2.1) + index) * 60;
      const targetX = goal.x;
      const targetY = clamp(goal.y + weave, TOP + 40, BOTTOM - 40);
      // Open grass ahead: run at it. A defender on the shoulder: shield the ball.
      const open = nearestFoe > 130;
      steer(player, targetX, targetY, open ? 290 : BALL.dribbleSpeed, dt);
      return;
    }

    if (weHaveIt) {
      // Off the ball, find space: drift toward the anchor, spread from the carrier,
      // and push up the pitch so a forward pass always has somewhere to go.
      const carrier = players[carrierIndex];
      const awayX = player.x - carrier.x;
      const awayY = player.y - carrier.y;
      const away = Math.hypot(awayX, awayY) || 1;
      const spread = away < AI.supportSpread ? (AI.supportSpread - away) / AI.supportSpread : 0;
      const push = player.roleName === 'FW' ? 110 : player.roleName === 'MF' ? 60 : 20;
      const targetX = anchor.x + (awayX / away) * spread * 60 + TEAMS[myTeam].attackDir * push;
      const targetY = anchor.y + (awayY / away) * spread * 60;
      steer(player, targetX, targetY, PLAYER.maxSpeed * AI.repositionSpeed, dt);
      return;
    }

    if (theyHaveIt) {
      const carrier = players[carrierIndex];
      let nearest = -1;
      let nearestDistance = Infinity;
      for (let i = 0; i < players.length; i += 1) {
        const mate = players[i];
        if (mate.team !== myTeam || mate.roleName === 'GK') continue;
        const d = distance(mate.x, mate.y, carrier.x, carrier.y);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearest = i;
        }
      }
      if (nearest === index) {
        // Cut the dribbler off: run at where they are going, not where they are.
        const leadX = carrier.x + carrier.vx * 0.28;
        const leadY = carrier.y + carrier.vy * 0.28;
        steer(player, leadX, leadY, PLAYER.maxSpeed * 1.1, dt);
        if (nearestDistance < AI.tackleRadius) tackle(index);
        return;
      }
      // Everyone else gets goal-side: between the ball and their own goal.
      const ownGoal = goalCentre(foeTeam);
      const guardX = carrier.x + (ownGoal.x - carrier.x) * 0.45;
      const guardY = carrier.y + (ownGoal.y - carrier.y) * 0.45;
      steer(player, guardX + (anchor.x - guardX) * 0.4, guardY + (anchor.y - guardY) * 0.4, PLAYER.maxSpeed * 1.0, dt);
      return;
    }

    // Loose ball: the nearest two on each side chase it, the rest hold shape.
    // A pass's intended receiver always goes to meet it, so passes find feet.
    let rank = 0;
    const mine = players
      .map((p, i) => ({ i, d: p.team === myTeam ? distance(p.x, p.y, ball.x, ball.y) : Infinity }))
      .sort((a, b) => a.d - b.d);
    for (const entry of mine) {
      if (entry.i === index) break;
      rank += 1;
    }
    if ((rank < 2 && ball.z < 14) || index === state.passTarget) {
      // Meet the ball where it is going, not where it is.
      steer(player, ball.x + ball.vx * 0.18, ball.y + ball.vy * 0.18, PLAYER.maxSpeed * 1.05, dt);
    } else {
      steer(player, anchor.x, anchor.y, PLAYER.maxSpeed * AI.repositionSpeed, dt);
    }
  }

  /** The human's player: the same legs as the AI, driven by keys and mouse. */
  function humanDrive(player, human, dt) {
    const speedBase = human.sprint && player.stamina > PLAYER.staminaExhaustedAt
      ? PLAYER.sprintSpeed
      : PLAYER.maxSpeed;
    const speed = speedBase * tiredFactor(player) * (player.stumble > 0 ? 0.4 : 1);
    player.sprinting = human.sprint && player.stamina > PLAYER.staminaExhaustedAt && (human.moveX !== 0 || human.moveY !== 0);
    if (player.sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaSprintDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRecover * dt);

    if (human.moveX !== 0 || human.moveY !== 0) {
      const length = Math.hypot(human.moveX, human.moveY) || 1;
      const wantX = (human.moveX / length) * speed;
      const wantY = (human.moveY / length) * speed;
      player.vx += (wantX - player.vx) * Math.min(1, PLAYER.turnRate * dt);
      player.vy += (wantY - player.vy) * Math.min(1, PLAYER.turnRate * dt);
      player.facing = Math.atan2(human.moveY, human.moveX);
    } else {
      player.vx *= Math.max(0, 1 - 8 * dt);
      player.vy *= Math.max(0, 1 - 8 * dt);
    }

    if (state.ball.carrier === state.controlled) {
      if (human.passPressed) {
        passBall(state.controlled, human.aimX, human.aimY);
      } else if (human.shootPressed) {
        const power = clamp(human.shootPower || 0.7, 0.15, 1);
        if (human.aimIsMouse) shootBall(state.controlled, power, human.aimX, human.aimY);
        else shootBall(state.controlled, power, undefined, undefined);
      }
    } else if (human.tacklePressed) {
      tackle(state.controlled);
    }
    if (human.switchPressed) {
      let best = -1;
      let bestDistance = Infinity;
      for (let i = 0; i < players.length; i += 1) {
        const mate = players[i];
        if (mate.team !== 0 || mate.roleName === 'GK' || i === state.controlled) continue;
        const d = distance(mate.x, mate.y, state.ball.x, state.ball.y);
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      }
      if (best >= 0) state.controlled = best;
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.carrier >= 0) {
      const carrier = players[ball.carrier];
      const ahead = carrier.stumble > 0 ? 6 : BALL.dribbleOffset;
      ball.x = carrier.x + Math.cos(carrier.facing) * ahead;
      ball.y = carrier.y + Math.sin(carrier.facing) * ahead;
      ball.z = 0;
      ball.vz = 0;
      if (carrier.sprinting) {
        const gap = distance(ball.x, ball.y, carrier.x, carrier.y);
        if (gap > PLAYER.controlRadius + 6) {
          ball.carrier = -1;
          carrier.hasBall = false;
          ball.vx = carrier.vx * 1.4;
          ball.vy = carrier.vy * 1.4;
        }
      }
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const drag = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= BALL.liftGravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // The boards: a bounce everywhere except the mouth of each goal, where the
    // ball runs on into the net until it is four units past the line: a goal.
    const inMouth = ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM;
    if (ball.x < LEFT) {
      if (inMouth) {
        if (ball.x < LEFT - 4) checkGoal(1);
      } else {
        ball.x = LEFT;
        ball.vx = Math.abs(ball.vx) * BALL.boardBounce;
      }
    }
    if (ball.x > RIGHT) {
      if (inMouth) {
        if (ball.x > RIGHT + 4) checkGoal(0);
      } else {
        ball.x = RIGHT;
        ball.vx = -Math.abs(ball.vx) * BALL.boardBounce;
      }
    }
    if (ball.y < TOP) {
      ball.y = TOP;
      ball.vy = Math.abs(ball.vy) * BALL.boardBounce;
    }
    if (ball.y > BOTTOM) {
      ball.y = BOTTOM;
      ball.vy = -Math.abs(ball.vy) * BALL.boardBounce;
    }
    // The posts: two small circles the ball can clip and spin off.
    for (const postY of [MOUTH_TOP, MOUTH_BOTTOM]) {
      for (const postX of [LEFT, RIGHT]) {
        const d = distance(ball.x, ball.y, postX, postY);
        if (d < BALL.radius + 4 && d > 0.01) {
          const nx = (ball.x - postX) / d;
          const ny = (ball.y - postY) / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx * BALL.postBounce;
            ball.vy -= 2 * dot * ny * BALL.postBounce;
          }
          ball.x = postX + nx * (BALL.radius + 4);
          ball.y = postY + ny * (BALL.radius + 4);
        }
      }
    }
    // The keeper's hands: a hard shot flying at the goal is parried away when
    // the keeper is close enough to reach it, closer meaning likelier.
    for (const keeper of players) {
      if (keeper.roleName !== 'GK' || ball.carrier >= 0 || ball.z > 22) continue;
      const speed = ballSpeed();
      if (speed < 300) continue;
      const d = distance(ball.x, ball.y, keeper.x, keeper.y);
      if (d > 54) continue;
      const headingAtGoal = keeper.team === 0 ? ball.vx < 0 : ball.vx > 0;
      if (!headingAtGoal) continue;
      if (random.next() > 1 - d / 64) continue;
      ball.vx = -ball.vx * 0.42;
      ball.vy = ball.vy * 0.4 + random.range(-160, 160);
      ball.vz = 26;
      ball.lastTouch = keeper.team;
      state.crowd = Math.min(1, state.crowd + 0.15);
      pushEvent(EVENT_SAVE, { team: keeper.team });
    }
    tryTrap();
  }

  /** The ball has crossed a goal line inside the posts: a goal, a banner, a roar. */
  function checkGoal(scoringTeam) {
    if (state.phase !== PHASE_PLAY) return;
    state.score[scoringTeam] += 1;
    const scorer = players[state.ball.lastTouch === scoringTeam ? state.ball.carrier : -1];
    const minute = Math.floor((MATCH_SECONDS - state.clock) / 60) + 1;
    state.goals.push({
      team: scoringTeam,
      minute,
      scorer: state.ball.lastTouch,
      score: [...state.score],
    });
    state.phase = PHASE_GOAL;
    state.phaseTimer = CELEBRATION_SECONDS;
    state.banner = 'GOAL!';
    state.bannerTimer = CELEBRATION_SECONDS;
    state.crowd = 1;
    pushEvent(EVENT_GOAL, { team: scoringTeam, score: [...state.score], minute });
    void scorer;
  }

  function endMatch() {
    state.phase = PHASE_OVER;
    state.phaseTimer = 0;
    state.banner = state.score[0] === state.score[1] ? 'FULL TIME — DRAW' : state.score[0] > state.score[1] ? 'FULL TIME — FOXES WIN' : 'FULL TIME — GULLS WIN';
    state.bannerTimer = 0;
    pushEvent(EVENT_FULLTIME, { score: [...state.score] });
    pushEvent(EVENT_WHISTLE, { blasts: 3 });
  }

  function step(dt, human) {
    state.events.length = 0;
    if (state.phase === PHASE_OVER) {
      state.crowd = Math.max(0.35, state.crowd - 0.02 * dt);
      return;
    }
    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        pushEvent(EVENT_WHISTLE, { blasts: 1 });
      }
      return;
    }
    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      state.bannerTimer -= dt;
      state.crowd = Math.max(0.6, state.crowd - 0.1 * dt);
      for (const player of players) {
        player.vx *= Math.max(0, 1 - 4 * dt);
        player.vy *= Math.max(0, 1 - 4 * dt);
        movePlayer(player, dt);
      }
      if (state.phaseTimer <= 0) {
        state.banner = '';
        resetKickoff(1 - state.goals[state.goals.length - 1].team);
      }
      return;
    }

    // PHASE_PLAY: the clock runs, the players run, the ball flies.
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      endMatch();
      return;
    }
    state.crowd = Math.max(0.3, state.crowd - 0.04 * dt);
    if (state.bannerTimer > 0) state.bannerTimer -= dt;

    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
      if (player.aiCooldown > 0) player.aiCooldown -= dt;
      if (player.stumble > 0) player.stumble -= dt;
      if (player.tackleTimer > 0) {
        player.tackleTimer -= dt;
        player.vx = player.tackleX * 520;
        player.vy = player.tackleY * 520;
      } else if (i === state.controlled && player.team === 0) {
        humanDrive(player, human, dt);
      } else {
        if (!player.sprinting) player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRecover * dt);
        aiDrive(player, i, dt);
      }
      movePlayer(player, dt);
    }
    separatePlayers();
    stepBall(dt);

    // The human's player changes hands when the ball does.
    if (state.ball.carrier >= 0 && players[state.ball.carrier].team === 0 && state.ball.carrier !== state.controlled) {
      const carrier = players[state.ball.carrier];
      if (carrier.roleName !== 'GK') state.controlled = state.ball.carrier;
    }
  }

  resetKickoff(0);

  return {
    state,
    step,
    reset() {
      state.score = [0, 0];
      state.clock = MATCH_SECONDS;
      state.goals = [];
      state.crowd = 0.35;
      state.banner = '';
      state.bannerTimer = 0;
      resetKickoff(0);
    },
    /** The events since the last step, for sounds and announcements; empties the queue. */
    takeEvents() {
      const out = state.events.slice();
      state.events.length = 0;
      return out;
    },
    kickoffFor(team) {
      resetKickoff(team);
    },
  };
}
