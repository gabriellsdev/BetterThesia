const PX_PER_MS = 0.15;
let START_MIDI = 36;
let KEY_COUNT = 61;
let KEYS = [];
let WHITE_KEYS = [];
let BLACK_KEYS = [];
const KEYS_BY_MIDI = new Map();
const particles = [];

function buildKeyboard(size) {
  KEYS = [];
  WHITE_KEYS = [];
  BLACK_KEYS = [];
  KEYS_BY_MIDI.clear();

  if (size === 61) { START_MIDI = 36; KEY_COUNT = 61; } // Começa no C2 (Dó 2)
  else if (size === 76) { START_MIDI = 28; KEY_COUNT = 76; } // Começa no E1 (Mi 1)
  else if (size === 88) { START_MIDI = 21; KEY_COUNT = 88; } // Começa no A0 (Lá 0)
  else if (size === 24) { START_MIDI = 64; KEY_COUNT = 24; } // Começa no E4 (Mi 4)

  for (let i = 0; i < KEY_COUNT; i++) {
    const midi = START_MIDI + i;
    const black = [1, 3, 6, 8, 10].includes(midi % 12);
    const key = { midi, black, active: false, x: 0, w: 0 };
    KEYS.push(key);
    KEYS_BY_MIDI.set(midi, key);
    if (black) BLACK_KEYS.push(key);
    else WHITE_KEYS.push(key);
  }

  computeKeyLayout();
}

function computeKeyLayout() {
  if (!keyboardCanvas || WHITE_KEYS.length === 0) return;
  const whiteWidth = keyboardCanvas.width / WHITE_KEYS.length;
  const blackWidth = whiteWidth * 0.6;

  let whiteIndex = 0;
  for (const key of KEYS) {
    if (!key.black) {
      key.x = whiteIndex * whiteWidth;
      key.w = whiteWidth;
      whiteIndex++;
    } else {
      key.x = whiteIndex * whiteWidth - blackWidth / 2;
      key.w = blackWidth;
    }
  }
}

buildKeyboard(61);

function highlightKey(midi, state) {
  const key = KEYS_BY_MIDI.get(midi);
  if (!key || key.active === state) return;
  key.active = state;
}

function getKeyByMidi(midi) {
  return KEYS_BY_MIDI.get(midi);
}

function getKeyAtPosition(x, y) {
  const blackHeight = keyboardCtx.canvas.height * 0.6;
  if (y <= blackHeight) {
    for (const key of BLACK_KEYS) {
      if (x >= key.x && x <= key.x + key.w) return key;
    }
  }
  for (const key of WHITE_KEYS) {
    if (x >= key.x && x <= key.x + key.w) return key;
  }
  return null;
}

function drawNotes() {
  ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  ctx2d.strokeStyle = "#000000";
  ctx2d.lineWidth = 1.5;

  for (const note of songNotes) {
    const key = getKeyByMidi(note.midi);
    if (!key) continue;

    const bottomY = canvas.height - (note.start - timeline.currentTime) * PX_PER_MS;
    const height = (note.end - note.start) * PX_PER_MS;
    const topY = bottomY - height;

    if (bottomY < 0 || topY > canvas.height) continue;

    if (note.hand === "left") {
      ctx2d.fillStyle = key.black ? "#cc3333" : "#ff8888";
    } else {
      ctx2d.fillStyle = key.black ? "#33cc33" : "#88ff88";
    }

    ctx2d.fillRect(key.x, topY, key.w, height);
    ctx2d.strokeRect(key.x + 0.5, topY + 0.5, Math.max(1, key.w - 1), Math.max(1, height - 1));
  }
}

function createParticles(x, color) {
  for (let i = 0; i < 13; i++) {
    particles.push({
      x: x,
      y: canvas.height - 2,
      vx: (Math.random() - 0.5) * 6,
      vy: -(Math.random() * 5 + 2),
      life: 1.0,
      color: color,
    });
  }
}

function drawParticles(ctx) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.25;
    p.life -= 0.035;

    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }

    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;
}

function drawKeyboard(ctx) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const whiteHeight = ctx.canvas.height;
  const blackHeight = ctx.canvas.height * 0.6;

  for (const key of WHITE_KEYS) {
    ctx.fillStyle = key.active ? "#7fb1b1" : "#eeeeee";
    ctx.fillRect(key.x, 0, key.w, whiteHeight);
    ctx.strokeStyle = "#000";
    ctx.strokeRect(key.x, 0, key.w, whiteHeight);
  }

  for (const key of BLACK_KEYS) {
    ctx.fillStyle = key.active ? "#00cccc" : "#111111";
    ctx.fillRect(key.x, 0, key.w, blackHeight);
  }

  if (waitingForUser) {
    for (const midi of expectedNotes) {
      const key = getKeyByMidi(midi);
      if (!key) continue;

      ctx.beginPath();
      const radius = key.black ? key.w * 0.25 : key.w * 0.2;
      const centerX = key.x + key.w / 2;
      const centerY = key.black ? blackHeight - radius - 10 : whiteHeight - radius - 15;

      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#ff3366";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function resizeCanvases() {
  const topbar = document.getElementById("topbar");
  const topbarHeight = topbar ? topbar.offsetHeight : 0;

  const screenWidth = window.innerWidth;
  canvas.width = screenWidth;
  keyboardCanvas.width = screenWidth;

  const keyboardHeight = keyboardCanvas.clientHeight || 160;
  keyboardCanvas.height = keyboardHeight;

  canvas.height = Math.max(100, window.innerHeight - topbarHeight - keyboardHeight);
  computeKeyLayout();
}