// Sistema de áudio e soundfont;

window.AudioContext = window.AudioContext || window.webkitAudioContext;
let ctx = null;
let pianoInstrument = null;
let pianoLoading = false;
let pianoLoadPromise = null;

const activeAudioNodes = {};

async function ensureAudioReady() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch (e) {
      return false;
    }
  }

  if (pianoInstrument) return true;

  if (!pianoLoadPromise) {
    pianoLoading = true;
    pianoLoadPromise = Soundfont.instrument(ctx, "acoustic_grand_piano", {
      soundfont: "MusyngKite",
      format: "mp3",
    })
      .then((instrument) => {
        pianoInstrument = instrument;
        pianoLoading = false;
        return true;
      })
      .catch((err) => {
        console.error("Erro ao carregar o piano:", err);
        pianoLoading = false;
        pianoLoadPromise = null;
        return false;
      });
  }

  return pianoLoadPromise;
}

function noteOn(note, velocity) {
  if (!ctx) return;

  keysPhysicallyPressed.add(note);

  if (activeAudioNodes[note]) {
    try { activeAudioNodes[note].stop(); } catch (e) {}
    delete activeAudioNodes[note];
  }

  if (pianoInstrument) {
    const vol = (velocity / 127) * 2.0;
    const audioNode = pianoInstrument.play(note, ctx.currentTime, {
      gain: vol,
      duration: 999,
    });
    activeAudioNodes[note] = audioNode;
  }
}

function noteOff(note) {
  keysPhysicallyPressed.delete(note);

  if (!isSustainDown) {
    if (activeAudioNodes[note]) {
      try { activeAudioNodes[note].stop(ctx.currentTime + 0.1); } catch (e) {}
      delete activeAudioNodes[note];
    }
  }
}

function releaseSustainedNotes() {
  for (const note in activeAudioNodes) {
    if (!keysPhysicallyPressed.has(parseInt(note, 10))) {
      try { activeAudioNodes[note].stop(ctx.currentTime + 0.1); } catch (e) {}
      delete activeAudioNodes[note];
    }
  }
}

function stopAllNotes() {
  for (const note in activeAudioNodes) {
    try { activeAudioNodes[note].stop(); } catch (e) {}
    delete activeAudioNodes[note];
  }

  keysPhysicallyPressed.clear();
  activeNotes.clear();

  for (const key of KEYS) {
    key.active = false;
  }

  for (const note of songNotes) {
    if (note.started && !note.stopped) {
      note.stopped = true;
    }
  }
}