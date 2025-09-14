// Retro 1980s ORBITA Controller App
let orbitaMidi = null;
let samples = {};
let currentPads = {};

// Initialize on load
document.addEventListener('DOMContentLoaded', async () => {
    initializeApp();
    setupEventListeners();
    createSamplePads();
    await loadSamplePacks();
});

// Initialize app
function initializeApp() {
    orbitaMidi = new OrbitaMIDI();
    orbitaMidi.onStatusChange = updateConnectionStatus;
    orbitaMidi.onMidiMessage = displayMidiMessage;
    
    // Initialize Tone.js with retro sounds
    window.audioEngine = {
        synth: new Tone.PolySynth(Tone.MonoSynth, {
            oscillator: { type: "sawtooth" },
            envelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 1 },
            filterEnvelope: { attack: 0.001, decay: 0.7, sustain: 0.1, release: 0.8, baseFrequency: 300, octaves: 4 }
        }).toDestination(),
        
        players: {},
        
        playNote: function(note, velocity, duration) {
            const freq = Tone.Frequency(note, "midi");
            const vel = velocity / 127;
            this.synth.triggerAttackRelease(freq, duration + "ms", undefined, vel);
        },
        
        playSample: async function(samplePath) {
            if (!this.players[samplePath]) {
                this.players[samplePath] = new Tone.Player(samplePath).toDestination();
                await Tone.loaded();
            }
            this.players[samplePath].start();
        }
    };
}

// Setup event listeners
function setupEventListeners() {
    // Connect button
    document.getElementById('connectMidi').addEventListener('click', connectMidi);
    
    // Motor controls
    document.getElementById('motorToggle').addEventListener('click', () => {
        const isRunning = orbitaMidi.toggleMotor();
        updateMotorButton(isRunning);
    });
    
    document.getElementById('motorSpeed').addEventListener('input', (e) => {
        const speed = parseInt(e.target.value);
        document.getElementById('motorSpeedValue').textContent = speed;
        orbitaMidi.setMotorSpeed(speed);
        updateLEDMeter(speed);
    });
    
    // Track controls
    document.querySelectorAll('.mute-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const trackNum = parseInt(e.target.dataset.track);
            const isMuted = orbitaMidi.toggleTrackMute(trackNum);
            e.target.classList.toggle('muted', isMuted);
            e.target.textContent = isMuted ? 'UNMUTE' : 'MUTE';
        });
    });
    
    // Track parameters
    document.querySelectorAll('.track-control').forEach(track => {
        const trackNum = parseInt(track.dataset.track);
        
        const velocitySlider = track.querySelector('.velocity');
        velocitySlider?.addEventListener('input', (e) => {
            orbitaMidi.updateTrackParam(trackNum, 'velocity', parseInt(e.target.value));
        });
        
        const lengthSlider = track.querySelector('.note-length');
        lengthSlider?.addEventListener('input', (e) => {
            orbitaMidi.updateTrackParam(trackNum, 'noteLength', parseInt(e.target.value));
        });
    });
    
    // Sample pack buttons
    document.querySelectorAll('.pack-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const packName = e.currentTarget.dataset.pack;
            await downloadSamplePack(packName);
        });
    });
    
    // Start audio context on first click
    document.addEventListener('click', async () => {
        if (Tone.context.state !== 'running') {
            await Tone.start();
            console.log('Audio context started');
        }
    }, { once: true });
}

// Connect MIDI
async function connectMidi() {
    const btn = document.getElementById('connectMidi');
    btn.disabled = true;
    btn.textContent = 'CONNECTING...';
    
    const success = await orbitaMidi.init();
    
    if (success) {
        btn.textContent = 'RECONNECT';
        animateConnection();
    } else {
        btn.textContent = 'CONNECT';
        alert('Failed to connect MIDI');
    }
    
    btn.disabled = false;
}

// Update connection status
function updateConnectionStatus(connected) {
    const statusText = document.getElementById('statusText');
    statusText.textContent = connected ? 'ONLINE' : 'OFFLINE';
    statusText.style.color = connected ? '#0f0' : '#f00';
    
    if (connected) {
        animateConnection();
    }
}

// Animate connection
function animateConnection() {
    const status = document.getElementById('statusText');
    status.style.animation = 'pulse 0.5s';
    setTimeout(() => {
        status.style.animation = '';
    }, 500);
}

// Update motor button
function updateMotorButton(isRunning) {
    const btn = document.getElementById('motorToggle');
    btn.classList.toggle('active', isRunning);
    
    if (isRunning) {
        btn.querySelector('.btn-text').textContent = 'ON';
    } else {
        btn.querySelector('.btn-text').textContent = 'OFF';
    }
}

// Update LED meter
function updateLEDMeter(value) {
    const leds = document.querySelectorAll('.led');
    const level = Math.ceil((value / 127) * 8);
    
    leds.forEach((led, index) => {
        if (index < level) {
            led.classList.add('active');
        } else {
            led.classList.remove('active');
        }
    });
}

// Create sample pads
function createSamplePads() {
    const container = document.getElementById('samplePads');
    container.innerHTML = '';
    
    for (let i = 0; i < 12; i++) {
        const pad = document.createElement('div');
        pad.className = 'sample-pad';
        pad.dataset.pad = i;
        
        const number = document.createElement('div');
        number.className = 'pad-number';
        number.textContent = i + 1;
        
        const name = document.createElement('div');
        name.className = 'pad-name';
        name.textContent = '';
        
        pad.appendChild(number);
        pad.appendChild(name);
        
        pad.addEventListener('click', () => playSamplePad(i));
        pad.addEventListener('touchstart', (e) => {
            e.preventDefault();
            playSamplePad(i);
        });
        
        container.appendChild(pad);
    }
}

// Play sample pad
function playSamplePad(padIndex) {
    const pad = document.querySelector(`[data-pad="${padIndex}"]`);
    
    if (currentPads[padIndex]) {
        // Visual feedback
        pad.style.background = 'linear-gradient(135deg, #00ff00, #00ffff)';
        setTimeout(() => {
            pad.style.background = '';
        }, 100);
        
        // Play sample
        if (window.audioEngine) {
            window.audioEngine.playSample(currentPads[padIndex].path);
        }
    }
}

// Load sample packs
async function loadSamplePacks() {
    try {
        const response = await fetch('/api/samples');
        const sampleList = await response.json();
        
        sampleList.forEach((sample, index) => {
            if (index < 12) {
                assignSampleToPad(index, sample);
            }
        });
    } catch (error) {
        console.error('Failed to load samples:', error);
    }
}

// Assign sample to pad
function assignSampleToPad(padIndex, sample) {
    currentPads[padIndex] = sample;
    
    const pad = document.querySelector(`[data-pad="${padIndex}"]`);
    if (pad) {
        pad.classList.add('loaded');
        const nameEl = pad.querySelector('.pad-name');
        if (nameEl) {
            nameEl.textContent = sample.name.split('.')[0].substring(0, 8);
        }
    }
}

// Download sample pack
async function downloadSamplePack(packName) {
    const statusEl = document.getElementById('downloadStatus');
    statusEl.textContent = `DOWNLOADING ${packName.toUpperCase()}...`;
    
    try {
        const response = await fetch('/api/download-pack', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ packName })
        });
        
        const result = await response.json();
        
        if (response.ok) {
            statusEl.textContent = `✓ ${packName.toUpperCase()} LOADED`;
            statusEl.style.color = '#0f0';
            
            // Reload samples
            await loadSamplePacks();
            
            // Clear status after 3 seconds
            setTimeout(() => {
                statusEl.textContent = '';
            }, 3000);
        } else {
            statusEl.textContent = `ERROR: ${result.error}`;
            statusEl.style.color = '#f00';
        }
    } catch (error) {
        statusEl.textContent = 'DOWNLOAD FAILED';
        statusEl.style.color = '#f00';
        console.error('Download error:', error);
    }
}

// Display MIDI message
function displayMidiMessage(message) {
    const monitor = document.getElementById('midiMonitor');
    const line = document.createElement('div');
    line.className = 'monitor-line';
    line.textContent = `[${message.time}] ${message.message || `MIDI: ${message.status}`}`;
    
    monitor.appendChild(line);
    
    // Keep only last 5 messages
    while (monitor.children.length > 5) {
        monitor.removeChild(monitor.firstChild);
    }
    
    // Auto scroll
    monitor.scrollTop = monitor.scrollHeight;
}

// UI callbacks for hardware
window.updateMotorUI = function(isRunning) {
    updateMotorButton(isRunning);
};

window.updateTrackMuteUI = function(trackNum, isMuted) {
    const btn = document.querySelector(`.mute-btn[data-track="${trackNum}"]`);
    if (btn) {
        btn.classList.toggle('muted', isMuted);
        btn.textContent = isMuted ? 'UNMUTE' : 'MUTE';
    }
};
