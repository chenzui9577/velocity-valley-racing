// Neon Valley Grand Prix — input: keyboard driving keys plus pointer steering on the stage edges, exposed as one state object.
export class Input {
  constructor(stageEl) {
    this.left = false; this.right = false; this.up = false; this.down = false;
    this.nitro = false; this.drift = false; this.anyKey = false;
    this.onPause = null;
    const down = (e) => {
      this.anyKey = true;
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': this.left = true; e.preventDefault(); break;
        case 'ArrowRight': case 'KeyD': this.right = true; e.preventDefault(); break;
        case 'ArrowUp': case 'KeyW': this.up = true; e.preventDefault(); break;
        case 'ArrowDown': case 'KeyS': this.down = true; e.preventDefault(); break;
        case 'ShiftLeft': case 'ShiftRight': this.nitro = true; break;
        case 'Space': this.drift = true; e.preventDefault(); break;
        case 'KeyP': case 'Escape': if (this.onPause) this.onPause(); break;
      }
    };
    const up = (e) => {
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': this.left = false; break;
        case 'ArrowRight': case 'KeyD': this.right = false; break;
        case 'ArrowUp': case 'KeyW': this.up = false; break;
        case 'ArrowDown': case 'KeyS': this.down = false; break;
        case 'ShiftLeft': case 'ShiftRight': this.nitro = false; break;
        case 'Space': this.drift = false; break;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    if (stageEl) {
      stageEl.addEventListener('pointerdown', (e) => {
        const rect = stageEl.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        if (x < 0.38) this.left = true; else if (x > 0.62) this.right = true; else this.up = true;
        this.pointerHeld = true;
      });
      window.addEventListener('pointerup', () => {
        if (this.pointerHeld) { this.left = false; this.right = false; this.pointerHeld = false; }
      });
    }
  }
}
