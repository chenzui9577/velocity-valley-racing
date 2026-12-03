// Neon Valley Grand Prix — boot: wires input, sound and the race engine together and starts the frame loop.
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Game } from './game.js';

const stage = document.getElementById('stage');
const input = new Input(stage);
const sound = new SoundBank();
const game = new Game(document, input, sound);
window.__neonValley = game;
requestAnimationFrame((t) => game.frame(t));
