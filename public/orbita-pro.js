// ORBITA Pro Controller - Advanced Synthesizer Engine

let orbitaMidi = null;
let audioContext = null;
let synthParams = {
    oscType: 'sawtooth',
    detune: 0,
    attack: 0.01,
    decay: 0.2,
    sustain: 0.4,
    release: 0.5,
    filterType: 'lowpass',
    filterCutoff: 2000,
    filterQ: 1,
    reverbWet: 0.2,
    delayTime: 0.25,
    delayFeedback: 0.3,
    delayMix: 0.25,
    distortion: 0
};

let reverb = null;
let delay = null;
let distortion = null;
let masterGain = null;

// Note mapping
let NOTE_TO_SOUND = {
    36: 'kick', 38: 'snare', 40: 'hihat', 41: 'clap',
    42: 'conga', 43: 'cowbell', 45: 'tamb', 47: 'kick',
    48: 'kick', 49: 'snare', 50: 'snare', 52: 'hihat',
    53: 'clap', 54: 'conga', 55: 'cowbell', 56: 'tamb',
    57: 'kick', 59: 'snare', 60: 'kick', 62: 'hihat',
    64: 'hihat', 65: 'clap', 67: 'cowbell', 69: 'tamb', 71: 'kick'
};

// Sequencer
let sequencerPattern = Array(16).fill(null).map(() => []);
let isPlaying = false;
let currentStep = 0;
let bpm = 120;
let sequencerInterval = null;

// Track volumes
let trackVolumes = [0.8, 0.8, 0.8, 0.8];

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await initAudio();
    setupMIDI();
    setupUI();
    setupVisualizer();
    createSequencer();
});

async function initAudio() {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    // Create master gain
    masterGain = audioContext.createGain();
    masterGain.connect(audioContext.destination);
    
    // Create effects chain
    setupEffects();
    
    // Resume on user interaction
    document.addEventListener('click', async () => {
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }
    }, { once: true });
}

function setupEffects() {
    // Create convolver reverb
    reverb = audioContext.createConvolver();
    const reverbGain = audioContext.createGain();
    reverbGain.gain.value = synthParams.reverbWet;
    reverb.connect(reverbGain);
    reverbGain.connect(masterGain);
    
    // Create impulse response for reverb
    const length = audioContext.sampleRate * 2;
    const impulse = audioContext.createBuffer(2, length, audioContext.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const channelData = impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) {
            channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
        }
    }
    reverb.buffer = impulse;
    
    // Create delay
    delay = audioContext.createDelay(5);
    delay.delayTime.value = synthParams.delayTime;
    const delayFeedback = audioContext.createGain();
    delayFeedback.gain.value = synthParams.delayFeedback;
    const delayGain = audioContext.createGain();
    delayGain.gain.value = synthParams.delayMix;
    
    delay.connect(delayFeedback);
    delayFeedback.connect(delay);
    delay.connect(delayGain);
    delayGain.connect(masterGain);
    
    // Create distortion
    distortion = audioContext.createWaveShaper();
    distortion.curve = makeDistortionCurve(0);
    distortion.connect(masterGain);
}

function makeDistortionCurve(amount) {
    const samples = 44100;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;
    
    for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    
    return curve;
}

function playSynthNote(note, velocity) {
    const freq = 440 * Math.pow(2, (note - 69) / 12);
    const time = audioContext.currentTime;
    
    // Create oscillator
    const osc = audioContext.createOscillator();
    osc.type = synthParams.oscType;
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime(synthParams.detune, time);
    
    // Create filter
    const filter = audioContext.createBiquadFilter();
    filter.type = synthParams.filterType;
    filter.frequency.setValueAtTime(synthParams.filterCutoff, time);
    filter.Q.setValueAtTime(synthParams.filterQ, time);
    
    // Create envelope
    const envelope = audioContext.createGain();
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(velocity / 127, time + synthParams.attack);
    envelope.gain.exponentialRampToValueAtTime(synthParams.sustain * velocity / 127, time + synthParams.attack + synthParams.decay);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + synthParams.attack + synthParams.decay + synthParams.release);
    
    // Connect chain
    osc.connect(filter);
    filter.connect(envelope);
    
    // Route through effects
    envelope.connect(masterGain); // Dry
    envelope.connect(reverb); // Reverb
    envelope.connect(delay); // Delay
    if (synthParams.distortion > 0) {
        envelope.connect(distortion);
    }
    
    // Start and stop
    osc.start(time);
    osc.stop(time + synthParams.attack + synthParams.decay + synthParams.release);
}

function playDrumSound(type) {
    const time = audioContext.currentTime;
    
    switch(type) {
        case 'kick':
            const kickOsc = audioContext.createOscillator();
            const kickGain = audioContext.createGain();
            kickOsc.frequency.setValueAtTime(60, time);
            kickOsc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);
            kickGain.gain.setValueAtTime(1, time);
            kickGain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
            kickOsc.connect(kickGain);
            kickGain.connect(masterGain);
            kickOsc.start(time);
            kickOsc.stop(time + 0.5);
            break;
            
        case 'snare':
        case 'hihat':
            const noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 0.1, audioContext.sampleRate);
            const noise = noiseBuffer.getChannelData(0);
            for (let i = 0; i < noise.length; i++) {
                noise[i] = Math.random() * 2 - 1;
            }
            const noiseSource = audioContext.createBufferSource();
            noiseSource.buffer = noiseBuffer;
            const noiseFilter = audioContext.createBiquadFilter();
            noiseFilter.type = 'highpass';
            noiseFilter.frequency.value = type === 'snare' ? 200 : 8000;
            const noiseGain = audioContext.createGain();
            noiseGain.gain.setValueAtTime(0.5, time);
            noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
            noiseSource.connect(noiseFilter);
            noiseFilter.connect(noiseGain);
            noiseGain.connect(masterGain);
            noiseSource.start(time);
            break;
            
        default:
            // Use synth for other sounds
            playSynthNote(60, 100);
    }
}

function setupMIDI() {
    orbitaMidi = new OrbitaMIDI();
    
    const originalHandleNoteOn = orbitaMidi.handleNoteOn.bind(orbitaMidi);
    orbitaMidi.handleNoteOn = function(channel, note, velocity) {
        const soundName = NOTE_TO_SOUND[note];
        
        if (soundName === 'synth' || !soundName) {
            playSynthNote(note, velocity);
        } else {
            playDrumSound(soundName);
        }
        
        // Visual feedback
        flashTrack(Math.min(4, Math.max(1, Math.floor(note / 12) - 2)));
        
        originalHandleNoteOn(channel, note, velocity);
    };
    
    orbitaMidi.onStatusChange = updateConnectionStatus;
}

function setupUI() {
    // Connect button
    document.getElementById('connectBtn').addEventListener('click', connectMIDI);
    
    // Motor button
    document.getElementById('motorBtn').addEventListener('click', toggleMotor);
    
    // Motor speed
    document.getElementById('motorSpeed').addEventListener('input', (e) => {
        const speed = parseInt(e.target.value);
        document.getElementById('speedValue').textContent = speed;
        if (orbitaMidi) {
            orbitaMidi.setMotorSpeed(speed);
        }
        updateMotorAnimation(speed);
    });
    
    // Tabs
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            switchTab(e.target.dataset.tab);
        });
    });
    
    // Synth controls
    setupSynthControls();
    setupEffectsControls();
    setupMappingControls();
    setupSequencerControls();
    
    // Presets
    setupPresets();
}

function setupSynthControls() {
    // Oscillator type
    document.getElementById('oscType').addEventListener('change', (e) => {
        synthParams.oscType = e.target.value;
    });
    
    // Detune
    const detuneSlider = document.getElementById('detune');
    detuneSlider.addEventListener('input', (e) => {
        synthParams.detune = parseInt(e.target.value);
        e.target.nextElementSibling.textContent = e.target.value;
    });
    
    // ADSR
    const adsrControls = ['attack', 'decay', 'sustain', 'release'];
    adsrControls.forEach(param => {
        const slider = document.getElementById(param);
        slider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value) / 100;
            synthParams[param] = value;
            
            let displayValue;
            if (param === 'sustain') {
                displayValue = `${e.target.value}%`;
            } else {
                displayValue = `${value.toFixed(2)}s`;
            }
            e.target.nextElementSibling.textContent = displayValue;
        });
    });
    
    // Filter
    document.getElementById('filterType').addEventListener('change', (e) => {
        synthParams.filterType = e.target.value;
    });
    
    document.getElementById('filterCutoff').addEventListener('input', (e) => {
        synthParams.filterCutoff = parseInt(e.target.value);
        e.target.nextElementSibling.textContent = `${e.target.value}Hz`;
    });
    
    document.getElementById('filterQ').addEventListener('input', (e) => {
        synthParams.filterQ = parseInt(e.target.value);
        e.target.nextElementSibling.textContent = e.target.value;
    });
}

function setupEffectsControls() {
    // Reverb
    document.getElementById('reverbWet').addEventListener('input', (e) => {
        synthParams.reverbWet = parseInt(e.target.value) / 100;
        e.target.nextElementSibling.textContent = `${e.target.value}%`;
    });
    
    document.getElementById('reverbSize').addEventListener('input', (e) => {
        e.target.nextElementSibling.textContent = `${e.target.value}%`;
        // Recreate reverb impulse with different size
    });
    
    // Delay
    document.getElementById('delayTime').addEventListener('input', (e) => {
        synthParams.delayTime = parseInt(e.target.value) / 100;
        if (delay) delay.delayTime.value = synthParams.delayTime;
        e.target.nextElementSibling.textContent = `${e.target.value * 10}ms`;
    });
    
    document.getElementById('delayFeedback').addEventListener('input', (e) => {
        synthParams.delayFeedback = parseInt(e.target.value) / 100;
        e.target.nextElementSibling.textContent = `${e.target.value}%`;
    });
    
    document.getElementById('delayMix').addEventListener('input', (e) => {
        synthParams.delayMix = parseInt(e.target.value) / 100;
        e.target.nextElementSibling.textContent = `${e.target.value}%`;
    });
    
    // Distortion
    document.getElementById('distortion').addEventListener('input', (e) => {
        synthParams.distortion = parseInt(e.target.value) / 100;
        if (distortion) distortion.curve = makeDistortionCurve(synthParams.distortion * 100);
        e.target.nextElementSibling.textContent = `${e.target.value}%`;
    });
}

function setupMappingControls() {
    // Note assignment
    document.getElementById('assignBtn').addEventListener('click', () => {
        const note = parseInt(document.getElementById('noteSelect').value);
        const sound = document.getElementById('soundSelect').value;
        NOTE_TO_SOUND[note] = sound;
        
        const info = document.getElementById('infoText');
        info.textContent = `Note ${note} → ${sound}`;
        setTimeout(() => { info.textContent = 'Ready'; }, 2000);
    });
    
    // Track mutes
    document.querySelectorAll('.mute-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const track = parseInt(e.target.dataset.track);
            if (orbitaMidi) {
                const isMuted = orbitaMidi.toggleTrackMute(track);
                e.target.classList.toggle('muted', isMuted);
                e.target.textContent = isMuted ? 'Unmute' : 'Mute';
            }
        });
    });
    
    // Track volumes
    document.querySelectorAll('.track-volume').forEach((slider, index) => {
        slider.addEventListener('input', (e) => {
            trackVolumes[index] = parseInt(e.target.value) / 100;
        });
    });
}

function createSequencer() {
    const container = document.getElementById('sequencer');
    
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 16; col++) {
            const step = document.createElement('div');
            step.className = 'seq-step';
            step.dataset.row = row;
            step.dataset.col = col;
            
            step.addEventListener('click', () => {
                step.classList.toggle('active');
                const stepIndex = col;
                const trackIndex = row;
                
                if (step.classList.contains('active')) {
                    sequencerPattern[stepIndex].push(trackIndex);
                } else {
                    const idx = sequencerPattern[stepIndex].indexOf(trackIndex);
                    if (idx > -1) sequencerPattern[stepIndex].splice(idx, 1);
                }
            });
            
            container.appendChild(step);
        }
    }
}

function setupSequencerControls() {
    document.getElementById('playSequence').addEventListener('click', () => {
        isPlaying = !isPlaying;
        if (isPlaying) {
            startSequencer();
            document.getElementById('playSequence').textContent = 'Stop';
        } else {
            stopSequencer();
            document.getElementById('playSequence').textContent = 'Play';
        }
    });
    
    document.getElementById('clearSequence').addEventListener('click', () => {
        sequencerPattern = Array(16).fill(null).map(() => []);
        document.querySelectorAll('.seq-step').forEach(step => {
            step.classList.remove('active', 'playing');
        });
    });
    
    document.getElementById('bpm').addEventListener('input', (e) => {
        bpm = parseInt(e.target.value);
        document.getElementById('bpmValue').textContent = bpm;
        if (isPlaying) {
            stopSequencer();
            startSequencer();
        }
    });
}

function startSequencer() {
    const stepTime = 60000 / (bpm * 4); // 16th notes
    
    sequencerInterval = setInterval(() => {
        // Clear previous playing indicator
        document.querySelectorAll('.seq-step.playing').forEach(step => {
            step.classList.remove('playing');
        });
        
        // Highlight current step
        document.querySelectorAll(`.seq-step[data-col="${currentStep}"]`).forEach(step => {
            step.classList.add('playing');
        });
        
        // Play sounds for this step
        sequencerPattern[currentStep].forEach(track => {
            const notes = [36, 38, 42, 46]; // Kick, snare, hihat, open hat
            playDrumSound(NOTE_TO_SOUND[notes[track]] || 'kick');
        });
        
        currentStep = (currentStep + 1) % 16;
    }, stepTime);
}

function stopSequencer() {
    if (sequencerInterval) {
        clearInterval(sequencerInterval);
        sequencerInterval = null;
    }
    currentStep = 0;
    document.querySelectorAll('.seq-step.playing').forEach(step => {
        step.classList.remove('playing');
    });
}

function setupPresets() {
    const presets = {
        'Init': { oscType: 'sine', filterCutoff: 20000, distortion: 0 },
        '808 Kit': { oscType: 'sine', filterCutoff: 500, distortion: 10 },
        'Synthwave': { oscType: 'sawtooth', filterCutoff: 2000, reverbWet: 40 },
        'Ambient': { oscType: 'triangle', filterCutoff: 1000, reverbWet: 60, delayMix: 40 },
        'Techno': { oscType: 'square', filterCutoff: 3000, distortion: 20 }
    };
    
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const presetName = btn.textContent;
            if (presets[presetName]) {
                loadPreset(presets[presetName]);
                document.getElementById('infoText').textContent = `Loaded preset: ${presetName}`;
            }
        });
    });
}

function loadPreset(preset) {
    Object.assign(synthParams, preset);
    // Update UI controls
    if (preset.oscType) document.getElementById('oscType').value = preset.oscType;
    if (preset.filterCutoff) {
        document.getElementById('filterCutoff').value = preset.filterCutoff;
        document.querySelector('#filterCutoff + .value').textContent = `${preset.filterCutoff}Hz`;
    }
    // Update other controls as needed
}

function switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    
    // Update tab panels
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.toggle('active', panel.id === `${tabName}-tab`);
    });
}

async function connectMIDI() {
    const btn = document.getElementById('connectBtn');
    btn.disabled = true;
    btn.textContent = 'Connecting...';
    
    const success = await orbitaMidi.init();
    
    if (success) {
        btn.textContent = 'Connected';
        updateConnectionStatus(true);
    } else {
        btn.textContent = 'Connect';
        alert('Failed to connect MIDI');
    }
    
    btn.disabled = false;
}

function updateConnectionStatus(connected) {
    const dot = document.getElementById('statusDot');
    const text = document.getElementById('statusText');
    
    dot.classList.toggle('connected', connected);
    text.textContent = connected ? 'Connected' : 'Disconnected';
}

function toggleMotor() {
    if (orbitaMidi) {
        const isRunning = orbitaMidi.toggleMotor();
        updateMotorUI(isRunning);
    }
}

function updateMotorUI(running) {
    const btn = document.getElementById('motorBtn');
    const disc = document.getElementById('orbitaDisc');
    
    btn.classList.toggle('active', running);
    btn.querySelector('.motor-status').textContent = running ? 'ON' : 'OFF';
    disc.classList.toggle('spinning', running);
}

function updateMotorAnimation(speed) {
    const disc = document.getElementById('orbitaDisc');
    const duration = 10 - (speed / 127) * 8;
    disc.style.animationDuration = `${duration}s`;
}

function flashTrack(trackNum) {
    const track = document.querySelector(`.track-${trackNum}`);
    if (track) {
        track.style.borderColor = '#00ff00';
        track.style.boxShadow = '0 0 30px #00ff00';
        setTimeout(() => {
            track.style.borderColor = '';
            track.style.boxShadow = '';
        }, 200);
    }
}

function setupVisualizer() {
    const canvas = document.getElementById('visualizer');
    const ctx = canvas.getContext('2d');
    
    // Simple waveform visualizer
    function draw() {
        ctx.fillStyle = 'rgba(10, 10, 15, 0.1)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Draw circles
        const time = Date.now() / 1000;
        ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            const radius = 50 + i * 40 + Math.sin(time + i) * 10;
            ctx.arc(200, 200, radius, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        requestAnimationFrame(draw);
    }
    
    draw();
}

// Export functions for external use
window.updateMotorUI = updateMotorUI;
