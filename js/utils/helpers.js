/*
  helpers.js - small tools that many other files need.
  Things like keeping a number between two limits, mixing two numbers, and checking
  what kind of screen and settings the visitor has. Nothing in here knows about the
  vase or the page; it is plain maths and browser checks.
*/

// Keep a number between a minimum and a maximum.
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

// Mix between start and end. amount 0 gives start, 1 gives end, 0.5 gives the middle.
export function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

// The opposite of lerp: where does value sit between start and end, as a number from 0 to 1?
export function inverseLerp(start, end, value) {
  if (start === end) {
    return 0;
  }
  return clamp((value - start) / (end - start), 0, 1);
}

// A soft S-curve from 0 to 1. Slow at the start and the end, quicker in the middle.
export function smoothstep(edgeStart, edgeEnd, value) {
  const amount = inverseLerp(edgeStart, edgeEnd, value);
  return amount * amount * (3 - 2 * amount);
}

// Frame-rate independent smoothing: how much to move towards a target this frame.
// "speed" is roughly how many times per second the gap closes by about two thirds.
export function dampingFactor(speed, deltaSeconds) {
  return 1 - Math.exp(-speed * deltaSeconds);
}

// True for phone-sized screens. We use this to make the 3D lighter and the layout simpler.
export function isMobileScreen() {
  return window.matchMedia('(max-width: 760px)').matches;
}

// True when the visitor has asked their system for less motion.
export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// True when the visitor uses a real mouse (not only a touch screen).
export function hasFinePointer() {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

// Write a number with leading zeros, for example 7 becomes "007".
export function padNumber(value, length) {
  return String(Math.round(value)).padStart(length, '0');
}

// Pick a random number between min and max.
export function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

// Wait for a number of milliseconds. Used with await.
export function wait(milliseconds) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}
