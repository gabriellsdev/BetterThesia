function shouldPlay(note) {
  const maxMIDI = START_MIDI + KEY_COUNT - 1;

  if (note.midi < START_MIDI || note.midi > maxMIDI) {
    return false;
  }
  
  if (practiceMode === "both") return true;
  return note.hand === practiceMode;

}

function onNoteDown(note, velocity = 100) {
  keysAlreadyUsed.delete(note);
  const key = getKeyByMidi(note);

  activeNotes.set(note, { start: timeline.currentTime, velocity });
  highlightKey(note, true);

  if (pianoInstrument && ctx && ctx.state === "running") {
    noteOn(note, velocity);
  } else {
    ensureAudioReady().then((ready) => {
      if (ready && activeNotes.has(note)) {
        noteOn(note, velocity);
      }
    });
  }

  if (waitingForUser) {
    if (expectedNotes.has(note)) {
      expectedNotes.delete(note);
      keysAlreadyUsed.add(note);
      registerHit();

      if (key) {
        const explosionColor = key.black ? "#00ffff" : "#aaffff";
        createParticles(key.x + key.w / 2, explosionColor);
      }

      if (expectedNotes.size === 0) {
        waitingForUser = false;
        timeline.playing = true;
        timeline.last = performance.now();
      }
    } else {
      combo = 0;
      scoreMultiplier = 1;
      updateScoreUI();
    }
  }
}

function onNoteUp(note) {
  if (!activeNotes.has(note)) return;

  activeNotes.delete(note);
  highlightKey(note, false);
  noteOff(note);

  keysPhysicallyPressed.delete(note);
  keysAlreadyUsed.delete(note);
}

function checkPracticeCollision() {
  if (practiceMode === "off" || waitingForUser) return;

  for (const note of songNotes) {
    if (timeline.currentTime >= note.start && !note.validated && shouldPlay(note)) {
      stopTimelineAndPrepare(note.start);

      songNotes
        .filter((n) => Math.abs(n.start - note.start) < 50 && shouldPlay(n))
        .forEach((n) => {
          expectedNotes.add(n.midi);
          n.validated = true;
        });

      for (const expectedMidi of expectedNotes) {
        if (activeNotes.has(expectedMidi) && !keysAlreadyUsed.has(expectedMidi)) {
          expectedNotes.delete(expectedMidi);
          keysAlreadyUsed.add(expectedMidi);
          registerHit();
        }
      }

      if (expectedNotes.size === 0) {
        waitingForUser = false;
        timeline.playing = true;
        timeline.last = performance.now();
      }
      break;
    }
  }
}

function stopTimelineAndPrepare(exactStartTime) {
  timeline.playing = false;
  waitingForUser = true;
  timeline.currentTime = exactStartTime;
}

function handleAutoPlayback() {
  for (const note of songNotes) {
    const isAutoPlayNote = 
      practiceMode === "off" || 
      (practiceMode === "left" && note.hand === "right") || 
      (practiceMode === "right" && note.hand === "left");   

    if (timeline.currentTime >= note.start && !note.started) {
      note.started = true;
      if (isAutoPlayNote) { highlightKey(note.midi, true); noteOn(note.midi, 100); }
    }

    if (timeline.currentTime >= note.end && !note.stopped) {
      note.stopped = true;
      if (isAutoPlayNote) { highlightKey(note.midi, false); noteOff(note.midi); }
    }
  }
}

function registerHit() {
  combo++;

  if (combo > maxComboThisSong) maxComboThisSong = combo;

  if (combo >= 30) scoreMultiplier = 4;
  else if (combo >= 20) scoreMultiplier = 3;
  else if (combo >= 10) scoreMultiplier = 2;
  else scoreMultiplier = 1;

  scoreHits += 10 * scoreMultiplier;
  updateScoreUI();
}

function updateScoreUI() {
  scoreDisplay.textContent = scoreHits + " Pontos";
  if (combo >= 10) {
    comboDisplay.style.display = "inline";
    comboDisplay.textContent = `🔥 ${combo} Combo (x${scoreMultiplier})`;
  } else {
    comboDisplay.style.display = "none";
  }
}

function resetScore() {
  scoreHits = 0;
  combo = 0;
  scoreMultiplier = 1;
  maxComboThisSong = 0;
  updateScoreUI();
}

function calculateMaxPossibleScore(totalNotes) {
  let maxScore = 0;
  for (let i = 1; i <= totalNotes; i++) {
    if (i >= 30) maxScore += 40;
    else if (i >= 20) maxScore += 30;
    else if (i >= 10) maxScore += 20;
    else maxScore += 10;
  }
  return maxScore;
}

function endGame() {
  timeline.playing = false;
  playPauseBtn.textContent = "▶";
  stopAllNotes();

  const totalNotasEsperadas = songNotes.filter((n) => shouldPlay(n)).length;
  const pontuacaoMaxima = calculateMaxPossibleScore(totalNotasEsperadas);

  const precisao = pontuacaoMaxima > 0 ? scoreHits / pontuacaoMaxima : 0;

  let rankStr = "D";
  let rankColor = "#ff4444";

  if (practiceMode === "off") {
    rankStr = "AUTO"; // Auto play não exibe rank
    rankColor = "#aaaaaa";
  } else if (precisao >= 0.9) {
    rankStr = "S";
    rankColor = "#00ffff";
  } else if (precisao >= 0.75) {
    rankStr = "A";
    rankColor = "#55ff55";
  } else if (precisao >= 0.5) {
    rankStr = "B";
    rankColor = "#ffff55";
  } else if (precisao >= 0.25) {
    rankStr = "C";
    rankColor = "#ffaa00";
  }

  const finalRankElement = document.getElementById("finalRank");
  finalRankElement.textContent = rankStr;
  finalRankElement.style.color = rankColor;

  const songName = currentSongName || "Musica";
  let highScore = parseInt(localStorage.getItem("highScore_" + songName) || "0", 10);

  if (practiceMode !== "off" && scoreHits > highScore) {
    highScore = scoreHits;
    localStorage.setItem("highScore_" + songName, highScore);
  }

  document.getElementById("finalScore").textContent = scoreHits;
  document.getElementById("maxCombo").textContent = maxComboThisSong;
  document.getElementById("highScoreDisplay").textContent = highScore;
  gameOverScreen.style.display = "flex";
}

speedSlider.addEventListener("input", (e) => {
  playbackRate = parseFloat(e.target.value);
  speedValue.textContent = playbackRate.toFixed(1) + "x";

  localStorage.setItem("betterThesia_speed", playbackRate);
});
const savedSpeed = localStorage.getItem("betterThesia_speed");

if (savedSpeed) {
  playbackRate = parseFloat(savedSpeed);
  speedSlider.value = playbackRate;
  speedValue.textContent = playbackRate.toFixed(1) + "x";
}


configBtn.addEventListener("click", () => {
  const isOpen = configMenu.classList.toggle("show");
  configBtn.setAttribute("aria-expanded", String(isOpen));
});

window.addEventListener("click", (e) => {
  if (!e.target.closest(".dropdown") && configMenu.classList.contains("show")) {
    configMenu.classList.remove("show");
    configBtn.setAttribute("aria-expanded", "false");
  }
});

modeSelect.addEventListener("change", (e) => {
  practiceMode = e.target.value;
  localStorage.setItem("betterThesia_practiceMode", practiceMode)
  if (waitingForUser) {
    waitingForUser = false;
    expectedNotes.clear();
    if (playPauseBtn.textContent === "⏸") {
      timeline.playing = true;
      timeline.last = performance.now(); 
    }
  }
});

const savedPracticeMode = localStorage.getItem("betterThesia_practiceMode");
if (savedPracticeMode) {
  practiceMode = savedPracticeMode;
  modeSelect.value = practiceMode;
};

function updatePcKeyboardHint() {
  if (pcKeyboardHint) {
    pcKeyboardHint.hidden = KEY_COUNT !== 24;
  }
}

document.getElementById("keyboardSize").addEventListener("change", (e) => {
  const newSize = parseInt(e.target.value, 10);
  buildKeyboard(newSize);
  resizeCanvases();
  updatePcKeyboardHint();

  localStorage.setItem("betterThesia_keyboardSize", newSize);
});
const savedSize = localStorage.getItem("betterThesia_keyboardSize");

if (savedSize) {
  const sizeInt = parseInt(savedSize, 10);
  document.getElementById("keyboardSize").value = sizeInt;

  buildKeyboard(sizeInt);
}
updatePcKeyboardHint();

// const midiInput = document.getElementById("midiInput");

document.getElementById("songSelect").addEventListener("change", async (e) => {
  const url = e.target.value;
  if (!url) return;

  if (url === "upload") {
    midiInput.click(); 
    e.target.value = "";
    return; 
  }

  const songTitle = e.target.options[e.target.selectedIndex].text;

  try {
    setSongName(songTitle); 
  } catch (error) {
    console.log(error);
  }
  
  timeline.playing = false;
  playPauseBtn.textContent = "▶";
  
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    processMidiData(arrayBuffer);
  } catch (err) {
    console.error("Erro ao carregar música:", err);
    alert("Erro ao carregar música. Verifique se o arquivo existe na pasta Midis!");
  }
  
  e.target.value = ""; 
});


function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

let lastDisplayedTimeText = "";
function updateTimeDisplay() {
  if (!timeDisplay) return;
  const text = `${formatTime(timeline.currentTime)} / ${formatTime(songDuration)}`;
  if (text !== lastDisplayedTimeText) {
    timeDisplay.textContent = text;
    lastDisplayedTimeText = text;
  }
}

playPauseBtn.addEventListener("click", async () => {
  if (songNotes.length === 0) {
    document.getElementById("songSelect").focus();
    return;
  }

  if (timeline.playing) {
    timeline.playing = false;
    playPauseBtn.textContent = "▶";
    stopAllNotes();
    return;
  }

  if (!pianoInstrument) {
    playPauseBtn.textContent = "⏳";
    const ready = await ensureAudioReady();
    if (!ready) {
      playPauseBtn.textContent = "▶";
      return;
    }
  } else if (ctx && ctx.state === "suspended") {
    await ctx.resume();
  }

  timeline.playing = true;
  timeline.last = performance.now();
  playPauseBtn.textContent = "⏸";
});

function seekTo(targetTimeMs) {
  stopAllNotes();
  timeline.currentTime = Math.max(0, Math.min(targetTimeMs, songDuration));

  for (const note of songNotes) {
    if (note.start < timeline.currentTime) {
      note.started = true;
      note.validated = true;
    } else {
      note.started = false;
      note.validated = false;
    }
    note.stopped = note.end <= timeline.currentTime;
  }

  if (waitingForUser) {
    waitingForUser = false;
    expectedNotes.clear();
    if (playPauseBtn.textContent === "⏸") {
      timeline.playing = true;
      timeline.last = performance.now();
    }
  }
}

function setSongName(newName) {
  currentSongName = newName;
  const nameDisplay = document.getElementById("songNameDisplay");
  const windowContainer = nameDisplay.parentElement;

  nameDisplay.textContent = newName;
  nameDisplay.classList.remove("scrolling-text");

  if (nameDisplay.scrollWidth > windowContainer.clientWidth) {
    nameDisplay.classList.add("scrolling-text");
  }

  return currentSongName;
}

function seek(offsetMs) { seekTo(timeline.currentTime + offsetMs); }
rewindBtn.addEventListener("click", () => seek(-5000));
forwardBtn.addEventListener("click", () => seek(5000));

let pointerPressedNote = null;

keyboardCanvas.addEventListener("pointerdown", (e) => {
  const rect = keyboardCanvas.getBoundingClientRect();
  const key = getKeyAtPosition(e.clientX - rect.left, e.clientY - rect.top);
  if (key) {
    pointerPressedNote = key.midi;
    onNoteDown(key.midi, 100);
  }
});

function releasePointerNote() {
  if (pointerPressedNote !== null) {
    onNoteUp(pointerPressedNote);
    pointerPressedNote = null;
  }
}

window.addEventListener("pointerup", releasePointerNote);
window.addEventListener("pointercancel", releasePointerNote);

progressBar.addEventListener("pointerdown", () => { isDraggingProgress = true; });
window.addEventListener("pointerup", () => { isDraggingProgress = false; });
window.addEventListener("pointercancel", () => { isDraggingProgress = false; });
progressBar.addEventListener("input", (e) => seekTo(parseFloat(e.target.value)));

midiInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  setSongName(file.name.replace(/\.(mid|midi)$/i, ""));
  timeline.playing = false;
  playPauseBtn.textContent = "▶";

  const reader = new FileReader();
  reader.onload = function (event) {
    processMidiData(event.target.result);
  };
  reader.readAsArrayBuffer(file);
  e.target.value = "";
});

function processMidiData(arrayBuffer) {
  const midiData = new Midi(arrayBuffer);
  songNotes.length = 0;

  const faixasComNotas = midiData.tracks.filter(track => track.notes.length > 0);
  let leftTrackIndex = -1; 

  if (faixasComNotas.length >= 2) {
    const faixasOrdenadas = [...faixasComNotas].sort((a, b) => {
      const mediaA = a.notes.reduce((soma, n) => soma + n.midi, 0) / a.notes.length;
      const mediaB = b.notes.reduce((soma, n) => soma + n.midi, 0) / b.notes.length;
      return mediaA - mediaB;
    });
    leftTrackIndex = midiData.tracks.indexOf(faixasOrdenadas[0]);
  }

  midiData.tracks.forEach((track, index) => {
    track.notes.forEach(note => {
      let maoDaNota = "right"; 
      if (faixasComNotas.length >= 2) maoDaNota = (index === leftTrackIndex) ? "left" : "right";
      else maoDaNota = note.midi < 60 ? "left" : "right";

      songNotes.push({
        midi: note.midi, start: note.time * 1000, end: (note.time + note.duration) * 1000,
        hand: maoDaNota, started: false, stopped: false, validated: false
      });
    });
  });

  songNotes.sort((a, b) => a.start - b.start);
  songDuration = songNotes.length > 0 ? Math.max(...songNotes.map(n => n.end)) : 0;
  progressBar.max = songDuration;
  progressBar.value = 0;

  timeline.currentTime = 0;
  expectedNotes.clear();
  waitingForUser = false;
  
  resizeCanvases();
  resetScore();
  updateTimeDisplay();
}

// Teclado Midi físico
function handleInput(e) {
  const [command, noteOrCC, velocityOrValue] = e.data;
  const messageType = command >> 4;

  if (messageType === 9 && velocityOrValue > 0) {
    onNoteDown(noteOrCC, velocityOrValue);
  } else if (messageType === 8 || (messageType === 9 && velocityOrValue === 0)) {
    onNoteUp(noteOrCC);
  } else if (messageType === 11 && noteOrCC === 64) {
    isSustainDown = velocityOrValue >= 64;
    if (!isSustainDown) releaseSustainedNotes();
  }
}

function updateMidiStatus(midiAccess) {
  if (!midiStatus) return;
  const connected = [];
  for (const input of midiAccess.inputs.values()) {
    if (input.state === "connected") {
      connected.push(input.name || "Dispositivo MIDI");
    }
  }
  midiStatus.textContent =
    connected.length > 0
      ? `🎹 MIDI: ${connected[0]}`
      : "🎹 MIDI: Nenhum dispositivo";
}

if (navigator.requestMIDIAccess) {
  navigator.requestMIDIAccess().then(
    (midiAccess) => {
      for (const input of midiAccess.inputs.values()) {
        input.onmidimessage = handleInput;
      }
      updateMidiStatus(midiAccess);

      midiAccess.onstatechange = (event) => {
        if (event.port.type === "input" && event.port.state === "connected") {
          event.port.onmidimessage = handleInput;
        }
        updateMidiStatus(midiAccess);
      };
    },
    () => {
      if (midiStatus) midiStatus.textContent = "🎹 MIDI: Acesso negado";
    }
  );
} else if (midiStatus) {
  midiStatus.textContent = "🎹 MIDI: Não suportado";
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape") {
    if (gameOverScreen.style.display === "flex") {
      gameOverScreen.style.display = "none";
    }
    if (configMenu.classList.contains("show")) {
      configMenu.classList.remove("show");
      configBtn.setAttribute("aria-expanded", "false");
    }
    return;
  }

  if (e.code === "Space") {
    const tag = document.activeElement?.tagName;
    if (tag === "SELECT" || tag === "INPUT" || tag === "BUTTON") {
      document.activeElement.blur();
    }
    e.preventDefault();
    playPauseBtn.click();
    return;
  }

  if (e.repeat) return;

  // Só ativa o teclado do PC se o teclado na tela for o de 24
  if (KEY_COUNT === 24) {
    const midiNote = pcKeyboardMap[e.key.toLowerCase()];
    
    if (midiNote) {
      pressedPcKeys.add(e.key.toLowerCase());
      onNoteDown(midiNote, 80); 
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (KEY_COUNT === 24) {
    const key = e.key.toLowerCase();
    const midiNote = pcKeyboardMap[key];
    
    if (midiNote && pressedPcKeys.has(key)) {
      pressedPcKeys.delete(key);
      onNoteUp(midiNote);
    }
  }
});

closeModalBtn.addEventListener("click", () => {
  gameOverScreen.style.display = "none";
});

restartBtn.addEventListener("click", () => {
  gameOverScreen.style.display = "none";
  
  // Reseta os estados das notas
  songNotes.forEach(note => {
    note.started = false;
    note.stopped = false;
    note.validated = false;
  });

  expectedNotes.clear();
  waitingForUser = false;
  
  // Reseta os combos e a pontuação
  if (typeof resetScore === "function") resetScore();

  seekTo(0);
  timeline.playing = true;
  playPauseBtn.textContent = "⏸";
  timeline.last = performance.now();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && timeline.playing) {
    timeline.playing = false;
    playPauseBtn.textContent = "▶";
    stopAllNotes();
  }
});

window.addEventListener("resize", resizeCanvases);

function update(now) {
  if (timeline.playing) {
    const delta = Math.min(now - timeline.last, 100);
    timeline.currentTime += delta * playbackRate;
    timeline.last = now;

    checkPracticeCollision();
    handleAutoPlayback();

    if (songDuration > 0 && timeline.currentTime >= songDuration) {
      endGame();
    }
  }

  if (!isDraggingProgress && songDuration > 0) {
    progressBar.value = timeline.currentTime;
  }
  updateTimeDisplay();

  drawNotes();
  drawParticles(ctx2d);
  drawKeyboard(keyboardCtx);

  requestAnimationFrame(update);
}

// Inicialização
resizeCanvases();
requestAnimationFrame(update);