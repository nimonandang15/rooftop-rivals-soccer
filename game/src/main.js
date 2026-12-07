// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and full time. Holding Space charges a shot and letting go strikes it; a mouse
// click passes toward the cursor; Q switches the player you run.
//
// ?seed=N fixes the kick-off scatter. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BALL, BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_SAVE, EVENT_SHOOT, EVENT_TACKLE, EVENT_WHISTLE, PHASE_GOAL, PHASE_KICKOFF, PHASE_OVER, PHASE_PLAY } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SWITCH, ACTION_TACKLE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
world.state.seed = seed;

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { best: readBest(), muted: false, charge: 0, aim: null };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui, 4.2, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let charge = 0;
  let wasCharging = false;
  let shotFlash = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    charge = 0;
    wasCharging = false;
    screen = SCREEN_PLAY;
    announce('Playing. Foxes versus Gulls, two minutes.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const score = world.state.score;
    const result = score[0] > score[1] ? 'won' : score[0] < score[1] ? 'lost' : 'drew';
    best = `Last result: Foxes ${result} ${score[0]}–${score[1]} vs Gulls`;
    saveBest(best);
    announce(`Full time. Foxes ${score[0]}, Gulls ${score[1]}. Press R to play again.`);
  }

  function humanInput() {
    const move = input.direction();
    const mouse = input.mouse;
    const aimWorld = mouse.inside ? renderer.toWorld(mouse.x, mouse.y) : null;
    const click = input.takeClick();
    return {
      moveX: move.x,
      moveY: move.y,
      sprint: input.sprinting,
      passPressed: click !== null && click.button === 0,
      shootPressed: false,
      shootPower: 0,
      tacklePressed: false,
      aimX: click ? renderer.toWorld(click.x, click.y).x : aimWorld ? aimWorld.x : FIELD.width - FIELD.margin,
      aimY: click ? renderer.toWorld(click.x, click.y).y : aimWorld ? aimWorld.y : FIELD.height / 2,
      aimIsMouse: click !== null || mouse.inside,
      switchPressed: false,
    };
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event.type === EVENT_GOAL) {
        audio.goalHorn();
        audio.cheer(2.6);
        const mouthX = event.team === 0 ? FIELD.width - FIELD.margin : FIELD.margin;
        renderer.burst(mouthX, FIELD.height / 2);
        announce(`Goal! ${event.team === 0 ? 'Foxes' : 'Gulls'} ${event.score[0]}–${event.score[1]}.`);
      } else if (event.type === EVENT_WHISTLE) {
        audio.whistle(event.blasts || 1);
        if (event.blasts === 1 && world.state.phase === PHASE_PLAY) announce('Kick-off.');
      } else if (event.type === EVENT_SHOOT) {
        audio.kick(0.5 + (event.power || 0.5) * 0.5);
        shotFlash = 0.12;
      } else if (event.type === EVENT_PASS) {
        audio.pass();
      } else if (event.type === EVENT_TACKLE) {
        audio.tackle();
      } else if (event.type === EVENT_SAVE) {
        audio.cheer(0.9);
        announce('Saved by the keeper!');
      } else if (event.type === EVENT_FULLTIME) {
        endMatch();
      } else if (event.type === EVENT_KICKOFF) {
        announce('Kick-off. Foxes to start.');
      }
    }
  }

  function step() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        audio.click();
        startMatch();
        return;
      }
      const click = input.takeClick();
      if (click) {
        audio.unlock();
        audio.click();
        startMatch();
        return;
      }
      return;
    }
    if (screen === SCREEN_OVER) {
      if ((actions & ACTION_RESTART) || (actions & ACTION_CONFIRM)) {
        audio.unlock();
        audio.click();
        startMatch();
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_RESTART) startMatch();
      return;
    }

    // SCREEN_PLAY: read the hands, charge the shot, step the world.
    const human = humanInput();
    if (actions & ACTION_SWITCH) human.switchPressed = true;
    if (actions & ACTION_TACKLE) human.tacklePressed = true;
    audio.unlock();
    const carrierIsMine = world.state.ball.carrier === world.state.controlled;
    const charging = input.shootCharging && carrierIsMine && world.state.phase === PHASE_PLAY;
    if (charging) {
      charge = Math.min(1, charge + STEP / BALL.chargeSeconds);
      wasCharging = true;
    } else {
      if (wasCharging && carrierIsMine && world.state.phase === PHASE_PLAY) {
        human.shootPressed = true;
        human.shootPower = Math.max(0.3, charge);
        human.aimIsMouse = false;
      }
      charge = 0;
      wasCharging = false;
    }
    world.step(STEP, human);
    handleEvents(world.takeEvents());
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_TITLE)) {
        if (screen === SCREEN_TITLE) {
          // The title screen idles the world behind the panel: a slow kick-about.
          world.step(STEP, { moveX: 0, moveY: 0, sprint: false, passPressed: false, shootPressed: false, shootPower: 0, tacklePressed: false, aimX: 914, aimY: 300, aimIsMouse: false, switchPressed: false });
          if (world.state.phase === PHASE_OVER || world.state.phase === PHASE_GOAL) world.reset();
          accumulator -= STEP;
          break;
        }
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // Paused and full-time still read their keys (resume, restart, mute).
      if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) step();
    }
    if (shotFlash > 0) shotFlash -= STEP;
    const mouse = input.mouse;
    const ui = {
      best,
      muted: audio.muted,
      charge,
      aim: mouse.inside && world.state.ball.carrier === world.state.controlled && screen === SCREEN_PLAY
        ? renderer.toWorld(mouse.x, mouse.y)
        : null,
    };
    renderer.draw(world.state, screen, ui, now / 1000, STEP);
  }

  // Leaving the tab pauses a running game rather than letting goals fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A right click never opens a menu over the pitch.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  announce('Rooftop Rivals. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
