// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (chase the ball, dribble at the goal, shoot when the angle is there,
// pass when a defender closes in), so the frame is what a short game really looks
// like and the same seed always gives the same frame.

import { AI, BALL, FIELD, MATCH_SECONDS, STEP } from './config.js';
import { PHASE_OVER, PHASE_PLAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 24;
const PLAY_CAP_SECONDS = 30;
const END_LIMIT_SECONDS = 400;

/** The autopilot's hands on the human's player: chase, dribble, shoot, pass. */
function autopilotDriver(world) {
  const state = world.state;
  const me = state.players[state.controlled];
  const ball = state.ball;
  const goalX = FIELD.width - FIELD.margin;
  const goalY = FIELD.height / 2;
  const driver = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passPressed: false,
    shootPressed: false,
    shootPower: 0.7,
    tacklePressed: false,
    aimX: goalX,
    aimY: goalY,
    aimIsMouse: false,
    switchPressed: false,
  };
  if (ball.carrier === state.controlled) {
    const distGoal = Math.hypot(goalX - me.x, goalY - me.y);
    let nearestFoe = Infinity;
    for (const player of state.players) {
      if (player.team !== 0) nearestFoe = Math.min(nearestFoe, Math.hypot(player.x - me.x, player.y - me.y));
    }
    // Only pull the trigger from close in; from distance, work the ball closer.
    // A defender on the shoulder is not a reason to give it away: ride the
    // challenge until the tackle is actually coming, then lay it off.
    if (distGoal < AI.shootRange * 0.9) {
      driver.shootPressed = true;
      driver.shootPower = 0.85;
      return driver;
    }
    if (nearestFoe < 48) {
      driver.passPressed = true;
      return driver;
    }
    const dx = goalX - me.x;
    const dy = goalY - me.y;
    const length = Math.hypot(dx, dy) || 1;
    // Weave a little so a straight chase from behind never quite catches up.
    const weave = Math.sin(world.state.clock * 2.1 + 3) * 0.35;
    const wx = dx / length - (dy / length) * weave;
    const wy = dy / length + (dx / length) * weave;
    const wLength = Math.hypot(wx, wy) || 1;
    driver.moveX = wx / wLength;
    driver.moveY = wy / wLength;
    driver.sprint = distGoal > 220;
    return driver;
  }
  if (ball.carrier >= 0 && state.players[ball.carrier].team === 0) {
    // A teammate has it: drift into space ahead of the ball.
    const targetX = Math.min(ball.x + 130, FIELD.width - FIELD.margin - 30);
    const targetY = ball.y + (me.y > FIELD.height / 2 ? -90 : 90);
    const dx = targetX - me.x;
    const dy = targetY - me.y;
    const length = Math.hypot(dx, dy) || 1;
    driver.moveX = dx / length;
    driver.moveY = dy / length;
    return driver;
  }
  // No one has it: chase it down, cutting across its path, and lunge when close.
  const leadX = ball.x + ball.vx * 0.2;
  const leadY = ball.y + ball.vy * 0.2;
  const dx = leadX - me.x;
  const dy = leadY - me.y;
  const length = Math.hypot(dx, dy) || 1;
  driver.moveX = dx / length;
  driver.moveY = dy / length;
  driver.sprint = length > 120;
  if (length < AI.tackleRadius + 6 && ball.carrier >= 0) driver.tacklePressed = true;
  return driver;
}

/** Step the world forward `seconds` of play under the autopilot's hands. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilotDriver(world));
    if (world.state.phase === PHASE_OVER) break;
  }
}

/** Stage one scene and hand back the screen the renderer should paint. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'start') {
    return { screen: SCREEN_TITLE, best: '' };
  }
  if (name === 'play') {
    // Play until the action reaches the attacking third, or the cap runs out.
    const cap = Math.floor(PLAY_CAP_SECONDS / STEP);
    let steps = 0;
    const warmup = Math.floor(PLAY_SECONDS / STEP);
    while (steps < cap) {
      world.step(STEP, autopilotDriver(world));
      steps += 1;
      const ball = world.state.ball;
      const attacking = ball.x > FIELD.width * 0.62;
      const flying = ball.carrier < 0 && Math.hypot(ball.vx, ball.vy) > 300;
      if (steps >= warmup && (attacking || flying) && world.state.phase === PHASE_PLAY) break;
      if (world.state.phase === PHASE_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    simulate(world, END_LIMIT_SECONDS);
    if (world.state.phase !== PHASE_OVER) {
      // The clock should have ended it; force the whistle if a phase stuck.
      world.state.clock = 0;
      world.state.phase = PHASE_OVER;
      world.state.banner = world.state.score[0] === world.state.score[1]
        ? 'FULL TIME — DRAW'
        : world.state.score[0] > world.state.score[1] ? 'FULL TIME — FOXES WIN' : 'FULL TIME — GULLS WIN';
    }
    return { screen: SCREEN_OVER, best: '' };
  }
  return { screen: SCREEN_TITLE, best: '' };
}

export { MATCH_SECONDS, BALL, autopilotDriver };
