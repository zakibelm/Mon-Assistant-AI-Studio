// Generates the single-file production-ready HTML to replace packages/artemis-voice/src/artemis_voice/web/index.html
export function generateModernDropInHtml(): string {
  return `<!doctype html>
<html lang="fr" class="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <title>Mon-Assistant — Console Vocale Pro</title>
  <style>
    :root {
      --bg: #090d16;
      --card: #131b2e;
      --card-border: #223254;
      --text: #f0f4fc;
      --text-muted: #8ba2c4;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --danger: #ef4444;
      --danger-hover: #dc2626;
      --ok: #10b981;
      --ok-hover: #059669;
      --warning: #f59e0b;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: var(--bg); color: var(--text); padding: 20px 16px; min-height: 100vh; display: flex; flex-direction: column; align-items: center; }
    .container { width: 100%; max-width: 520px; display: flex; flex-direction: column; gap: 16px; }
    .header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 8px; border-bottom: 1px solid var(--card-border); }
    .logo { font-size: 1.15rem; font-weight: 700; display: flex; align-items: center; gap: 8px; color: #fff; }
    .badge { font-size: 0.72rem; padding: 4px 8px; border-radius: 9999px; background: rgba(59,130,246,0.15); color: #60a5fa; border: 1px solid rgba(59,130,246,0.3); font-weight: 600; }
    .card { background: var(--card); border: 1px solid var(--card-border); border-radius: 16px; padding: 18px; box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
    .input-group { display: flex; flex-direction: column; gap: 6px; }
    .input-label { font-size: 0.8rem; color: var(--text-muted); font-weight: 500; }
    input[type="password"], input[type="text"] { width: 100%; background: #0a0f1d; border: 1px solid var(--card-border); border-radius: 10px; padding: 10px 14px; color: #fff; font-size: 0.9rem; outline: none; transition: border-color .2s; }
    input:focus { border-color: var(--accent); }
    .mic-section { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 24px 0 16px; }
    .mic-button { width: 140px; height: 140px; border-radius: 50%; border: none; background: radial-gradient(circle, #3b82f6 0%, #1d4ed8 100%); color: #fff; font-size: 1.05rem; font-weight: 600; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 10px 25px rgba(59,130,246,0.35); transition: transform .15s, box-shadow .15s, background .2s; touch-action: none; user-select: none; }
    .mic-button:active, .mic-button.recording { transform: scale(0.96); background: radial-gradient(circle, #ef4444 0%, #b91c1c 100%); box-shadow: 0 0 35px rgba(239,68,68,0.6); }
    canvas#waveform { width: 100%; height: 50px; border-radius: 8px; background: #0a0f1d; }
    textarea#transcript { width: 100%; min-height: 90px; background: #0a0f1d; border: 1px solid var(--card-border); border-radius: 12px; padding: 12px; color: #fff; font-size: 0.95rem; line-height: 1.5; resize: vertical; outline: none; }
    .intent-banner { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 10px; font-size: 0.85rem; font-weight: 500; }
    .intent-safe { background: rgba(16,185,129,0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.3); }
    .intent-sensitive { background: rgba(245,158,11,0.15); color: #fbbf24; border: 1px solid rgba(245,158,11,0.3); }
    .btn-row { display: flex; gap: 10px; }
    .btn { flex: 1; padding: 12px 18px; border-radius: 10px; border: none; font-size: 0.95rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: background .15s, opacity .15s; }
    .btn-go { background: var(--ok); color: #fff; }
    .btn-go:hover { background: var(--ok-hover); }
    .btn-go:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-stop { background: var(--danger); color: #fff; flex: 0 0 110px; }
    .btn-stop:hover { background: var(--danger-hover); }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 100; }
    .modal { background: #131b2e; border: 1px solid var(--card-border); border-radius: 16px; padding: 24px; width: 100%; max-width: 360px; text-align: center; }
    .pin-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 18px 0; }
    .pin-btn { background: #1e293b; border: 1px solid var(--card-border); color: #fff; font-size: 1.3rem; font-weight: 600; padding: 14px; border-radius: 10px; cursor: pointer; }
    .pin-btn:active { background: #334155; }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">
        <span>🎙️</span>
        <span>Mon-Assistant Vocale</span>
      </div>
      <div class="badge" id="connBadge">Loopback 127.0.0.1</div>
    </div>

    <div class="card">
      <div class="input-group">
        <label class="input-label" for="token">Jeton d'autorisation (Bearer API Token)</label>
        <input id="token" type="password" placeholder="Jeton d'accès (optionnel en local)" autocomplete="off">
      </div>
      <div style="display:flex; justify-content:space-between; margin-top:12px; font-size:0.85rem; color:var(--text-muted)">
        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
          <input type="checkbox" id="voiceOn" checked> 🔊 Synthèse vocale (TTS)
        </label>
        <span id="sttEngineLabel">Faster-Whisper (16kHz)</span>
      </div>
    </div>

    <div class="card">
      <div class="mic-section">
        <canvas id="waveform"></canvas>
        
        <!-- État 1 : Bouton Parler initial -->
        <div id="idleMicBox" style="display:flex; flex-direction:column; align-items:center;">
          <button id="mic" class="mic-button" type="button">
            <span style="font-size:1.8rem">🎤</span>
            <span id="micLabel">PARLER</span>
          </button>
          <div style="font-size:0.8rem; color:var(--text-muted); margin-top:8px;">Cliquez pour parler (options Pause & Arrêt)</div>
        </div>

        <!-- État 2 : Contrôles actifs Pause et Arrêt -->
        <div id="activeMicBox" style="display:none; flex-direction:column; align-items:center; width:100%; gap:12px;">
          <div style="font-size:0.85rem; font-weight:600; color:#38bdf8; display:flex; align-items:center; gap:6px;">
            <span style="width:8px; height:8px; border-radius:50%; background:#ef4444;" id="recDot"></span>
            <span id="recStatusLabel">ÉCOUTE EN COURS</span>
          </div>
          <div class="btn-row" style="width:100%; max-width:340px;">
            <button id="pauseBtn" class="btn" style="background:#f59e0b; color:#090d16;" type="button">⏸ Pause</button>
            <button id="stopRecBtn" class="btn" style="background:#ef4444; color:#fff;" type="button">⏹ Arrêt</button>
          </div>
          <button id="cancelRecBtn" type="button" style="background:transparent; border:none; color:var(--text-muted); font-size:0.75rem; cursor:pointer;">Annuler sans transcrire</button>
        </div>
      </div>

      <div class="input-group" style="margin-top:8px;">
        <label class="input-label" for="transcript">Commande comprise (modifiable avant exécution) :</label>
        <textarea id="transcript" placeholder="La commande vocale s'affichera ici..."></textarea>
      </div>

      <div id="intentBox" class="intent-banner intent-safe" style="margin-top:12px;" hidden>
        <span id="intentIcon">🛡️</span>
        <span id="intentText">Prêt pour exécution</span>
      </div>

      <div class="btn-row" style="margin-top:14px;">
        <button id="run" class="btn btn-go" type="button" disabled>⚡ Exécuter</button>
        <button id="stop" class="btn btn-stop" type="button">⏹ Arrêter</button>
      </div>

      <div id="status" style="margin-top:12px; font-size:0.85rem; text-align:center; color:var(--text-muted);">Prêt</div>
    </div>
  </div>

  <!-- Modal PIN de sécurité -->
  <div id="pinModal" class="modal-backdrop" hidden>
    <div class="modal">
      <h3 style="margin-bottom:8px; color:#fbbf24;">⚠️ Action Sensible Détectée</h3>
      <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:12px;">Entrez le code d'approbation (PIN) pour confirmer cette action irréversible sur le téléphone :</p>
      <input id="pinDisplay" type="password" style="font-size:1.5rem; letter-spacing:8px; text-align:center;" readonly>
      <div class="pin-grid">
        <button class="pin-btn" onclick="addPin('1')">1</button>
        <button class="pin-btn" onclick="addPin('2')">2</button>
        <button class="pin-btn" onclick="addPin('3')">3</button>
        <button class="pin-btn" onclick="addPin('4')">4</button>
        <button class="pin-btn" onclick="addPin('5')">5</button>
        <button class="pin-btn" onclick="addPin('6')">6</button>
        <button class="pin-btn" onclick="addPin('7')">7</button>
        <button class="pin-btn" onclick="addPin('8')">8</button>
        <button class="pin-btn" onclick="addPin('9')">9</button>
        <button class="pin-btn" style="color:var(--danger)" onclick="clearPin()">C</button>
        <button class="pin-btn" onclick="addPin('0')">0</button>
        <button class="pin-btn" style="color:var(--ok)" onclick="submitPin()">OK</button>
      </div>
      <button class="btn" style="background:#1e293b; color:#fff; width:100%;" onclick="closePinModal()">Annuler</button>
    </div>
  </div>

  <script>
    // Embedded Audio Processing & Artemis Client Connector
    const $ = id => document.getElementById(id);
    const mic = $('mic'), micLabel = $('micLabel'), transcript = $('transcript'), runBtn = $('run'), stopBtn = $('stop'), statusEl = $('status'), intentBox = $('intentBox'), intentText = $('intentText'), tokenInput = $('token'), voiceOn = $('voiceOn'), canvas = $('waveform');
    const TARGET_RATE = 16000;
    let audioCtx, analyser, micStream, scriptProcessor, pcmData = [], isRecording = false, isPaused = false, currentPin = '', confirmToken = '';

    // Init token from storage
    try { tokenInput.value = sessionStorage.getItem('artemis_token') || ''; } catch(e){}
    tokenInput.addEventListener('change', () => { try { sessionStorage.setItem('artemis_token', tokenInput.value); } catch(e){} });

    function addPin(num) { if (currentPin.length < 6) { currentPin += num; $('pinDisplay').value = currentPin; } }
    function clearPin() { currentPin = ''; $('pinDisplay').value = ''; }
    function closePinModal() { $('pinModal').hidden = true; clearPin(); }
    function openPinModal(token) { confirmToken = token; currentPin = ''; $('pinDisplay').value = ''; $('pinModal').hidden = false; }

    function getHeaders(isJson) {
      const h = { 'X-Artemis-Voice': '1' };
      if (isJson) h['Content-Type'] = 'application/json';
      if (tokenInput.value) h['Authorization'] = 'Bearer ' + tokenInput.value;
      return h;
    }

    async function apiFetch(path, options) {
      const candidates = ['/api/voice' + path, '/api' + path, path];
      for (const url of candidates) {
        try {
          const res = await fetch(url, options);
          if (res.status !== 404) return res;
        } catch (e) {}
      }
      return fetch(candidates[0], options);
    }

    // Audio Visualizer
    const canvasCtx = canvas.getContext('2d');
    function drawWave() {
      requestAnimationFrame(drawWave);
      canvasCtx.fillStyle = '#0a0f1d';
      canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
      if (!isRecording || !analyser) {
        canvasCtx.strokeStyle = '#223254';
        canvasCtx.beginPath();
        canvasCtx.moveTo(0, canvas.height / 2);
        canvasCtx.lineTo(canvas.width, canvas.height / 2);
        canvasCtx.stroke();
        return;
      }
      const buffer = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(buffer);
      canvasCtx.strokeStyle = '#3b82f6';
      canvasCtx.lineWidth = 2;
      canvasCtx.beginPath();
      const sliceWidth = canvas.width / buffer.length;
      let x = 0;
      for (let i = 0; i < buffer.length; i++) {
        const v = buffer[i] / 128.0;
        const y = (v * canvas.height) / 2;
        if (i === 0) canvasCtx.moveTo(x, y); else canvasCtx.lineTo(x, y);
        x += sliceWidth;
      }
      canvasCtx.stroke();
    }
    drawWave();

    // Start Audio
    async function startRecording() {
      if (isRecording) return;
      try {
        pcmData = [];
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const source = audioCtx.createMediaStreamSource(micStream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        scriptProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
        source.connect(analyser);
        analyser.connect(scriptProcessor);
        scriptProcessor.connect(audioCtx.destination);
        isPaused = false;
        scriptProcessor.onaudioprocess = e => {
          if (!isRecording || isPaused) return;
          const input = e.inputBuffer.getChannelData(0);
          for (let i = 0; i < input.length; i++) pcmData.push(input[i]);
        };
        isRecording = true;
        $('idleMicBox').style.display = 'none';
        $('activeMicBox').style.display = 'flex';
        $('recDot').style.background = '#ef4444';
        $('recStatusLabel').textContent = 'ÉCOUTE EN COURS';
        $('pauseBtn').textContent = '⏸ Pause';
        statusEl.textContent = 'Écoute en cours... Parlez librement.';
      } catch (err) {
        statusEl.textContent = 'Erreur micro : ' + err.message;
      }
    }

    function togglePause() {
      if (!isRecording) return;
      isPaused = !isPaused;
      if (isPaused) {
        if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
        $('recDot').style.background = '#f59e0b';
        $('recStatusLabel').textContent = 'MICRO EN PAUSE';
        $('pauseBtn').textContent = '▶ Reprendre';
        statusEl.textContent = 'Enregistrement en pause.';
      } else {
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        $('recDot').style.background = '#ef4444';
        $('recStatusLabel').textContent = 'ÉCOUTE EN COURS';
        $('pauseBtn').textContent = '⏸ Pause';
        statusEl.textContent = 'Écoute reprise...';
      }
    }

    function cancelRecording() {
      if (!isRecording) return;
      isRecording = false;
      isPaused = false;
      $('idleMicBox').style.display = 'flex';
      $('activeMicBox').style.display = 'none';
      if (micStream) micStream.getTracks().forEach(t => t.stop());
      if (audioCtx) audioCtx.close();
      pcmData = [];
      statusEl.textContent = 'Enregistrement annulé.';
    }

    async function stopRecording() {
      if (!isRecording) return;
      isRecording = false;
      isPaused = false;
      $('idleMicBox').style.display = 'flex';
      $('activeMicBox').style.display = 'none';
      statusEl.textContent = 'Transcription Whisper en cours...';
      if (micStream) micStream.getTracks().forEach(t => t.stop());
      if (audioCtx) audioCtx.close();

      const samples = new Float32Array(pcmData);
      const wavBlob = toWav(downsample(samples, audioCtx ? audioCtx.sampleRate : 44100), TARGET_RATE);
      uploadAudio(wavBlob);
    }

    mic.addEventListener('click', startRecording);
    $('pauseBtn').addEventListener('click', togglePause);
    $('stopRecBtn').addEventListener('click', stopRecording);
    $('cancelRecBtn').addEventListener('click', cancelRecording);

    function downsample(buf, inRate) {
      if (inRate === TARGET_RATE) return buf;
      const ratio = inRate / TARGET_RATE, out = new Float32Array(Math.floor(buf.length / ratio));
      for (let i = 0; i < out.length; i++) {
        const start = Math.floor(i * ratio), end = Math.min(Math.floor((i + 1) * ratio), buf.length);
        let s = 0; for (let j = start; j < end; j++) s += buf[j];
        out[i] = s / (end - start || 1);
      }
      return out;
    }

    function toWav(f32, rate) {
      const b = new ArrayBuffer(44 + f32.length * 2), v = new DataView(b);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); v.setUint32(4, 36 + f32.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      w(36, 'data'); v.setUint32(40, f32.length * 2, true);
      for (let i = 0; i < f32.length; i++) {
        const s = Math.max(-1, Math.min(1, f32[i]));
        v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      }
      return new Blob([b], { type: 'audio/wav' });
    }

    async function uploadAudio(wavBlob) {
      try {
        const res = await apiFetch('/transcribe', { method: 'POST', headers: getHeaders(false), body: wavBlob });
        if (!res.ok) throw new Error('Erreur HTTP ' + res.status);
        const data = await res.json();
        transcript.value = data.text || '';
        runBtn.disabled = !data.text;
        micLabel.textContent = 'Maintenir';
        statusEl.textContent = 'Prêt';
        evaluateText(data.text);
      } catch (e) {
        statusEl.textContent = 'Erreur : ' + e.message;
        micLabel.textContent = 'Maintenir';
      }
    }

    function evaluateText(text) {
      const lower = text.toLowerCase();
      const sens = ['payer', 'acheter', 'virement', 'supprimer', 'effacer', 'mot de passe', 'formater', 'pay', 'delete'];
      const isSens = sens.some(w => lower.includes(w));
      intentBox.hidden = false;
      if (isSens) {
        intentBox.className = 'intent-banner intent-sensitive';
        intentText.textContent = 'Action sensible détectée : validation PIN requise.';
      } else {
        intentBox.className = 'intent-banner intent-safe';
        intentText.textContent = 'Action sûre : prête pour exécution directe.';
      }
    }

    runBtn.addEventListener('click', async () => {
      const text = transcript.value.trim();
      if (!text) return;
      statusEl.textContent = 'Envoi à Artemis...';
      try {
        const res = await apiFetch('/execute', { method: 'POST', headers: getHeaders(true), body: JSON.stringify({ text }) });
        const data = await res.json();
        if (data.requires_confirmation) {
          openPinModal(data.confirm_token);
        } else {
          statusEl.textContent = 'Tâche lancée : ' + (data.task_id || 'OK');
        }
      } catch (e) { statusEl.textContent = 'Erreur : ' + e.message; }
    });

    stopBtn.addEventListener('click', async () => {
      statusEl.textContent = 'Arrêt d\\'urgence envoyé...';
      try {
        await apiFetch('/stop', { method: 'POST', headers: getHeaders(true) });
        statusEl.textContent = 'Assistant stoppé immédiatement.';
      } catch(e) {}
    });

    async function submitPin() {
      if (!currentPin) return;
      statusEl.textContent = 'Validation du PIN...';
      try {
        const res = await apiFetch('/confirm', {
          method: 'POST',
          headers: getHeaders(true),
          body: JSON.stringify({ token: confirmToken, pin: currentPin })
        });
        const data = await res.json();
        if (data.success) {
          closePinModal();
          statusEl.textContent = 'Action confirmée et exécutée avec succès !';
        } else {
          alert('Code PIN incorrect : ' + (data.error || 'Accès refusé'));
        }
      } catch (e) { alert('Erreur : ' + e.message); }
    }
  </script>
</body>
</html>`;
}
