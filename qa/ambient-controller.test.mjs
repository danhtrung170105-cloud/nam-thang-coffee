import test from 'node:test';
import assert from 'node:assert/strict';
import { createAmbientController } from '../frontend/src/lib/ambientController.js';

function fixture() {
  const events = new Map(), pending = [];
  const player = {
    paused: true, pauses: 0,
    addEventListener(name, callback) { events.set(name, callback); },
    play() { this.paused = false; return new Promise((resolve, reject) => pending.push({ resolve, reject })); },
    pause() { this.paused = true; this.pauses++; events.get('pause')?.(); },
  };
  let created = 0;
  const controller = createAmbientController(() => { created++; return player; });
  return { controller, player, pending, events, created: () => created };
}

test('does not create or autoplay audio when mounted', () => {
  const f = fixture(); assert.equal(f.created(), 0); assert.equal(f.controller.status(), 'off');
});

test('normal playback can be stopped immediately', async () => {
  const { controller, player, pending } = fixture();
  const start = controller.toggle(); assert.equal(controller.status(), 'loading');
  pending[0].resolve(); assert.equal(await start, true); assert.equal(controller.status(), 'playing');
  await controller.toggle(); assert.equal(controller.status(), 'off'); assert.equal(player.paused, true);
});

test('cancel while loading prevents a late play promise from restarting music', async () => {
  const { controller, player, pending, events } = fixture();
  const start = controller.toggle();
  await controller.toggle(); assert.equal(controller.status(), 'off'); assert.equal(player.paused, true);
  events.get('playing')(); pending[0].resolve();
  assert.equal(await start, false); assert.equal(controller.status(), 'off'); assert.equal(player.paused, true);
});

test('a stale rejected request does not disable a newer play request', async () => {
  const { controller, pending } = fixture();
  const old = controller.toggle(); await controller.toggle(); const next = controller.toggle();
  pending[0].reject(new Error('aborted old playback')); await old;
  assert.equal(controller.status(), 'loading'); pending[1].resolve(); await next;
  assert.equal(controller.status(), 'playing');
});

test('playback failure is visible and retryable', async () => {
  const { controller, pending } = fixture();
  const start = controller.toggle(); pending[0].reject(new Error('network error')); await start;
  assert.equal(controller.status(), 'error');
  const retry = controller.toggle(); pending[1].resolve(); await retry; assert.equal(controller.status(), 'playing');
});

test('real pause and media error events update the UI status', async () => {
  const { controller, pending, events } = fixture();
  const start = controller.toggle(); pending[0].resolve(); await start;
  events.get('pause')(); assert.equal(controller.status(), 'off');
  const next = controller.toggle(); events.get('error')(); assert.equal(controller.status(), 'error');
  pending[1].resolve(); await next; assert.equal(controller.status(), 'error');
});

test('subscriptions can be removed and stopping never starts an unused player', async () => {
  const f = fixture(), updates = [];
  const unsubscribe = f.controller.subscribe((value) => updates.push(value));
  await f.controller.stop(); assert.equal(f.created(), 0);
  const start = f.controller.toggle(); f.pending[0].resolve(); await start;
  assert.deepEqual(updates, ['loading', 'playing']); unsubscribe(); await f.controller.stop();
  assert.deepEqual(updates, ['loading', 'playing']);
});
