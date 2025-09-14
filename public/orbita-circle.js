// Orbita Circular Interface with Working Audio
let orbitaMidi = null;
let audioContext = null;
let motorRunning = false;
let samples = {};
let buffers = {};

// Synthesized drum sounds using Web Audio API
const SYNTH_DRUMS = {
    kick: { type: 'kick', freq: 60, decay: 0.5 },
    snare: { type: 'snare', freq: 200, decay: 0.2 },
    hihat: { type: 'hihat', freq: 8000, decay: 0.1 },
    clap: { type: 'clap', freq: 1500, decay: 0.15 },
    conga: { type: 'conga', freq: 400, decay: 0.3 },
    cowbell: { type: 'cowbell', freq: 800, decay: 0.2 },
    tamb: { type: 'tamb', freq: 5000, decay: 0.15 }
};

// Note to color/sound mapping based on actual Orbita note values
let NOTE_TO_SOUND = {
    36: 'kick',    // C2 - Red
    38: 'snare',   // D2 - Orange  
    40: 'hihat',   // E2 - Yellow
    41: 'clap',    // F2 - Green
    42: 'conga',   // F#2 - Sensor detection
    43: 'cowbell', // G2 - Cyan
    45: 'tamb',    // A2 - Blue
    47: 'kick',    // B2 - Purple
    48: 'kick',    // C3
    49: 'snare',   // C#3 - SENSOR 2 (TRACK B)
    50: 'snare',   // D3
    52: 'hihat',   // E3
    53: 'clap',    // F3
    54: 'conga',   // F#3
    55: 'cowbell', // G3
    56: 'tamb',    // G#3 - Purple magnet
    57: 'kick',    // A3
    59: 'snare',   // B3
    60: 'kick',    // C4
    62: 'hihat',   // D4 - SENSOR 4 (TRACK T) - Changed from snare to hihat
    64: 'hihat',   // E4
    65: 'clap',    // F4
    67: 'cowbell', // G4
    69: 'tamb',    // A4
    71: 'kick'     // B4
};

// Initialize on load
document.addEventListener('DOMContentLoaded', async () => {
    await initAudio();
    setupMIDI();
    setupEventListeners();
    await loadDefaultSamples();
});

// Initialize Web Audio API
async function initAudio() {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    // Resume on user interaction
    document.addEventListener('click', async () => {
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
            console.log('Audio context resumed');
        }
    }, { once: true });
}

// Synthesize drum sounds
function synthesizeDrum(drumType) {
    const time = audioContext.currentTime;
    const drum = SYNTH_DRUMS[drumType];
    
    // Create oscillator and gain
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();
    
    // Configure based on drum type
    switch(drumType) {
        case 'kick':
            osc.frequency.setValueAtTime(drum.freq, time);
            osc.frequency.exponentialRampToValueAtTime(0.01, time + drum.decay);
            gain.gain.setValueAtTime(1, time);
            gain.gain.exponentialRampToValueAtTime(0.01, time + drum.decay);
            break;
            
        case 'snare':
            // Use noise for snare
            const noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 0.2, audioContext.sampleRate);
            const noise = noiseBuffer.getChannelData(0);
            for (let i = 0; i < noise.length; i++) {
                noise[i] = Math.random() * 2 - 1;
            }
            const noiseSource = audioContext.createBufferSource();
            noiseSource.buffer = noiseBuffer;
            
            filter.type = 'highpass';
            filter.frequency.value = drum.freq;
            
            noiseSource.connect(filter);
            filter.connect(gain);
            gain.connect(audioContext.destination);
            
            gain.gain.setValueAtTime(0.8, time);
            gain.gain.exponentialRampToValueAtTime(0.01, time + drum.decay);
            
            noiseSource.start(time);
            return;
            
        case 'hihat':
        case 'tamb':
            // High frequency noise
            const hhBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 0.05, audioContext.sampleRate);
            const hhNoise = hhBuffer.getChannelData(0);
            for (let i = 0; i < hhNoise.length; i++) {
                hhNoise[i] = Math.random() * 2 - 1;
            }
            const hhSource = audioContext.createBufferSource();
            hhSource.buffer = hhBuffer;
            
            filter.type = 'highpass';
            filter.frequency.value = drum.freq;
            filter.Q.value = 10;
            
            hhSource.connect(filter);
            filter.connect(gain);
            gain.connect(audioContext.destination);
            
            gain.gain.setValueAtTime(0.5, time);
            gain.gain.exponentialRampToValueAtTime(0.01, time + drum.decay);
            
            hhSource.start(time);
            return;
            
        case 'clap':
            // Multiple short bursts
            for (let i = 0; i < 3; i++) {
                const clapTime = time + i * 0.03;
                const clapGain = audioContext.createGain();
                const clapOsc = audioContext.createOscillator();
                
                clapOsc.frequency.value = drum.freq;
                clapOsc.connect(clapGain);
                clapGain.connect(audioContext.destination);
                
                clapGain.gain.setValueAtTime(0.3, clapTime);
                clapGain.gain.exponentialRampToValueAtTime(0.01, clapTime + 0.02);
                
                clapOsc.start(clapTime);
                clapOsc.stop(clapTime + 0.02);
            }
            return;
            
        case 'conga':
        case 'cowbell':
            osc.frequency.setValueAtTime(drum.freq, time);
            gain.gain.setValueAtTime(0.7, time);
            gain.gain.exponentialRampToValueAtTime(0.01, time + drum.decay);
            
            filter.type = 'bandpass';
            filter.frequency.value = drum.freq;
            filter.Q.value = 15;
            break;
    }
    
    // Connect and play
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    
    osc.start(time);
    osc.stop(time + drum.decay);
}

// Play sound
function playSound(soundName) {
    if (!SYNTH_DRUMS[soundName]) {
        console.warn(`Unknown sound: ${soundName}`);
        return;
    }
    
    // Synthesize the drum sound
    synthesizeDrum(soundName);
    
    // Visual feedback
    showMagnetHit(soundName);
}

// Setup MIDI
function setupMIDI() {
    orbitaMidi = new OrbitaMIDI();
    
    // Override handleNoteOn to play our samples
    const originalHandleNoteOn = orbitaMidi.handleNoteOn.bind(orbitaMidi);
    orbitaMidi.handleNoteOn = function(channel, note, velocity) {
        console.log(`Note On: ${note} Velocity: ${velocity}`);
        
        // Ensure audio context is running
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume().then(() => {
                console.log('Audio context resumed for playback');
            });
        }
        
        // Play the corresponding sound
        const soundName = NOTE_TO_SOUND[note];
        if (soundName) {
            console.log(`Playing sound: ${soundName} for note ${note}`);
            playSound(soundName);
            
            // Show which track triggered
            const track = Math.min(4, Math.max(1, Math.floor(note / 12) - 2));
            animateTrack(track, note);
        } else {
            console.log(`No sound mapped for note ${note}`);
        }
        
        // Call original handler for other functionality
        originalHandleNoteOn(channel, note, velocity);
    };
    
    orbitaMidi.onStatusChange = updateConnectionStatus;
}

// Setup event listeners
function setupEventListeners() {
    // Connect button
    document.getElementById('connectBtn').addEventListener('click', connectMIDI);
    
    // Motor button
    document.getElementById('motorBtn').addEventListener('click', toggleMotor);
    
    // Motor speed
    document.getElementById('motorSpeed').addEventListener('input', (e) => {
        const speed = parseInt(e.target.value);
        document.getElementById('speedDisplay').textContent = speed;
        if (orbitaMidi) {
            orbitaMidi.setMotorSpeed(speed);
        }
        
        // Adjust rotation speed
        const disc = document.getElementById('orbitaDisc');
        const duration = 10 - (speed / 127) * 8; // 2-10 seconds
        disc.style.animationDuration = `${duration}s`;
    });
    
    // Track mutes
    document.querySelectorAll('.track-mute-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const track = parseInt(e.target.dataset.track);
            if (orbitaMidi) {
                const isMuted = orbitaMidi.toggleTrackMute(track);
                e.target.classList.toggle('muted', isMuted);
                e.target.textContent = isMuted ? `Unmute ${['R','B','I','T'][track-1]}` : `Mute ${['R','B','I','T'][track-1]}`;
            }
        });
    });
    
    // Test sound button
    document.getElementById('testSound').addEventListener('click', () => {
        console.log('Testing sound...');
        if (audioContext.state === 'suspended') {
            audioContext.resume();
        }
        // Play test kick drum
        playSound('kick');
        setTimeout(() => playSound('snare'), 200);
        setTimeout(() => playSound('hihat'), 400);
    });
    
    // Sound assignment
    document.getElementById('assignSound').addEventListener('click', () => {
        const note = parseInt(document.getElementById('noteSelect').value);
        const sound = document.getElementById('soundSelect').value;
        NOTE_TO_SOUND[note] = sound;
        console.log(`Assigned ${sound} to note ${note}`);
        
        // Show confirmation
        const status = document.getElementById('loadStatus');
        status.textContent = `✓ Note ${note} now plays ${sound}`;
        status.style.color = '#00ff00';
        setTimeout(() => { status.textContent = ''; }, 2000);
        
        // Test the new assignment
        playSound(sound);
    });
}

// Connect MIDI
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
        alert('Failed to connect to MIDI');
    }
    
    btn.disabled = false;
}

// Update connection status
function updateConnectionStatus(connected) {
    const dot = document.getElementById('statusDot');
    const text = document.getElementById('statusText');
    
    dot.classList.toggle('connected', connected);
    text.textContent = connected ? 'Connected' : 'Disconnected';
}

// Toggle motor
function toggleMotor() {
    if (orbitaMidi) {
        motorRunning = orbitaMidi.toggleMotor();
        updateMotorUI(motorRunning);
    }
}

// Update motor UI
function updateMotorUI(running) {
    const btn = document.getElementById('motorBtn');
    const disc = document.getElementById('orbitaDisc');
    
    btn.classList.toggle('active', running);
    disc.classList.toggle('spinning', running);
    
    window.updateMotorUI = updateMotorUI;
}

// Animate track when magnet detected
function animateTrack(trackNum, note) {
    const track = document.querySelector(`.track-${trackNum}`);
    if (track) {
        // Flash the track
        track.style.borderColor = '#00ff00';
        track.style.boxShadow = '0 0 30px #00ff00';
        
        setTimeout(() => {
            track.style.borderColor = '';
            track.style.boxShadow = '';
        }, 200);
    }
    
    // Add magnet dot
    const indicator = document.getElementById(`track${trackNum}-magnets`);
    if (indicator) {
        const dot = document.createElement('div');
        dot.className = 'magnet-dot';
        dot.style.background = getNoteColor(note);
        
        // Position randomly on the circle
        const angle = Math.random() * Math.PI * 2;
        const radius = 45; // percentage
        dot.style.left = `${50 + radius * Math.cos(angle)}%`;
        dot.style.top = `${50 + radius * Math.sin(angle)}%`;
        
        indicator.appendChild(dot);
        
        // Remove after animation
        setTimeout(() => dot.remove(), 500);
    }
}

// Get color for note
function getNoteColor(note) {
    const colors = ['#ff0000', '#ff8800', '#ffff00', '#00ff00', '#00ffff', '#0088ff', '#8800ff'];
    return colors[note % 7];
}

// Show magnet hit visual
function showMagnetHit(soundName) {
    // Update color legend to show which sound played
    const soundElements = document.querySelectorAll('.sound-name');
    soundElements.forEach(el => {
        if (el.textContent.toLowerCase().includes(soundName.substring(0, 4))) {
            el.style.background = 'rgba(0, 255, 0, 0.3)';
            setTimeout(() => {
                el.style.background = '';
            }, 200);
        }
    });
}

// Initialize synthesized drums
async function loadDefaultSamples() {
    const status = document.getElementById('loadStatus');
    status.textContent = '✓ Drum synthesizer ready!';
    status.style.color = '#00ff00';
    
    // Test audio context
    if (audioContext.state === 'suspended') {
        status.textContent = 'Click anywhere to activate audio';
        status.style.color = '#ffaa00';
    }
    
    setTimeout(() => {
        status.textContent = '';
    }, 3000);
}

// Load sample pack from server
async function loadSamplePack(packType) {
    const status = document.getElementById('loadStatus');
    status.textContent = `Loading ${packType}...`;
    
    try {
        const response = await fetch('/api/download-pack', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                packName: packType === 'drums' ? 'retro-drums' : 'synth-leads' 
            })
        });
        
        if (response.ok) {
            // Reload samples from server
            const samplesResponse = await fetch('/api/samples');
            const samples = await samplesResponse.json();
            
            // Load new samples
            for (const sample of samples) {
                if (sample.name.includes(packType)) {
                    await loadAudioBuffer(sample.path, sample.name);
                }
            }
            
            status.textContent = `✓ ${packType} loaded!`;
            status.style.color = '#00ff00';
        }
    } catch (error) {
        status.textContent = 'Failed to load pack';
        status.style.color = '#ff0000';
    }
    
    setTimeout(() => {
        status.textContent = '';
    }, 3000);
}

// Track mute UI callback
window.updateTrackMuteUI = function(trackNum, isMuted) {
    const btn = document.querySelector(`.track-mute-btn[data-track="${trackNum}"]`);
    if (btn) {
        btn.classList.toggle('muted', isMuted);
        btn.textContent = isMuted ? `Unmute ${['R','B','I','T'][trackNum-1]}` : `Mute ${['R','B','I','T'][trackNum-1]}`;
    }
};
