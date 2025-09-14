// Main Application
let orbitaMidi = null;
let audioContext = null;
let audioEngine = null;
let samples = [];
let beats = [];

// Initialize application
document.addEventListener('DOMContentLoaded', async () => {
    // Initialize Orbita MIDI
    orbitaMidi = new OrbitaMIDI();
    
    // Setup audio context
    setupAudioEngine();
    
    // Setup event listeners
    setupEventListeners();
    
    // Load initial samples and beats
    loadSamples();
    loadBeats();
    
    // Setup MIDI callbacks
    orbitaMidi.onStatusChange = updateConnectionStatus;
    orbitaMidi.onMidiMessage = logMidiMessage;
});

// Audio Engine setup using Tone.js
function setupAudioEngine() {
    // Initialize Tone.js
    window.audioEngine = {
        synth: new Tone.PolySynth(Tone.Synth).toDestination(),
        sampler: null,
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
        },
        
        stopAll: function() {
            this.synth.releaseAll();
            Object.values(this.players).forEach(player => player.stop());
        }
    };
}

// UI update callbacks for hardware button presses
window.updateMotorUI = function(isRunning) {
    const btn = document.getElementById('motorToggle');
    btn.classList.toggle('running', isRunning);
    btn.textContent = isRunning ? 'Stop Motor' : 'Start Motor';
};

window.updateTrackMuteUI = function(trackNum, isMuted) {
    const btn = document.querySelector(`.mute-btn[data-track="${trackNum}"]`);
    if (btn) {
        btn.classList.toggle('muted', isMuted);
        btn.textContent = isMuted ? 'Unmute' : 'Mute';
    }
};

window.updateLooperUI = function(state) {
    const btn = document.getElementById('looperBtn');
    const status = document.getElementById('looperStatus');
    
    switch(state) {
        case 'recording':
            btn.classList.add('recording');
            btn.classList.remove('playing');
            btn.textContent = 'Stop Recording';
            status.textContent = 'Recording...';
            break;
        case 'playing':
            btn.classList.remove('recording');
            btn.classList.add('playing');
            btn.textContent = 'Stop Playback';
            status.textContent = 'Playing...';
            break;
        default:
            btn.classList.remove('recording', 'playing');
            btn.textContent = 'Start Recording';
            status.textContent = 'Ready';
    }
};

// Setup all event listeners
function setupEventListeners() {
    // MIDI Connection
    document.getElementById('connectMidi').addEventListener('click', connectMidi);
    
    // Track controls
    document.querySelectorAll('.mute-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const trackNum = parseInt(e.target.dataset.track);
            const isMuted = orbitaMidi.toggleTrackMute(trackNum);
            e.target.classList.toggle('muted', isMuted);
            e.target.textContent = isMuted ? 'Unmute' : 'Mute';
        });
    });
    
    // Track parameters
    document.querySelectorAll('.track').forEach(track => {
        const trackNum = parseInt(track.dataset.track);
        
        // Note length
        const noteLengthSlider = track.querySelector('.note-length');
        const noteLengthValue = track.querySelector('.note-length-value');
        noteLengthSlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            noteLengthValue.textContent = value + 'ms';
            orbitaMidi.updateTrackParam(trackNum, 'noteLength', value);
        });
        
        // Velocity
        const velocitySlider = track.querySelector('.velocity');
        const velocityValue = track.querySelector('.velocity-value');
        velocitySlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            velocityValue.textContent = value;
            orbitaMidi.updateTrackParam(trackNum, 'velocity', value);
        });
        
        // Probability
        const probabilitySlider = track.querySelector('.probability');
        const probabilityValue = track.querySelector('.probability-value');
        probabilitySlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            probabilityValue.textContent = value + '%';
            orbitaMidi.updateTrackParam(trackNum, 'probability', value);
        });
    });
    
    // Motor controls
    document.getElementById('motorToggle').addEventListener('click', () => {
        const isRunning = orbitaMidi.toggleMotor();
        const btn = document.getElementById('motorToggle');
        btn.classList.toggle('running', isRunning);
        btn.textContent = isRunning ? 'Stop Motor' : 'Start Motor';
    });
    
    document.getElementById('motorSpeed').addEventListener('input', (e) => {
        const value = parseInt(e.target.value);
        document.getElementById('motorSpeedValue').textContent = value;
        orbitaMidi.setMotorSpeed(value);
    });
    
    // Looper control
    document.getElementById('looperBtn').addEventListener('click', () => {
        const state = orbitaMidi.toggleLooper();
        const btn = document.getElementById('looperBtn');
        const status = document.getElementById('looperStatus');
        
        switch(state) {
            case 'recording':
                btn.classList.add('recording');
                btn.classList.remove('playing');
                btn.textContent = 'Stop Recording';
                status.textContent = 'Recording...';
                break;
            case 'playing':
                btn.classList.remove('recording');
                btn.classList.add('playing');
                btn.textContent = 'Stop Playback';
                status.textContent = 'Playing...';
                break;
            default:
                btn.classList.remove('recording', 'playing');
                btn.textContent = 'Start Recording';
                status.textContent = 'Ready';
        }
    });
    
    // MIDI Channel selection
    document.getElementById('midiChannel').addEventListener('change', (e) => {
        orbitaMidi.setMIDIChannel(parseInt(e.target.value));
    });
    
    // Color to note mapping
    document.querySelectorAll('.note-select').forEach(select => {
        select.addEventListener('change', (e) => {
            const color = e.target.dataset.color;
            const note = parseInt(e.target.value);
            orbitaMidi.updateColorNoteMapping(color, note);
        });
    });
    
    // Sample upload
    document.getElementById('uploadSampleBtn').addEventListener('click', uploadSample);
    
    // Beat upload
    document.getElementById('uploadBeatBtn').addEventListener('click', uploadBeat);
    
    // Beat download
    document.getElementById('downloadBeatBtn').addEventListener('click', downloadBeat);
    
    // Clear MIDI log
    document.getElementById('clearLog').addEventListener('click', () => {
        document.getElementById('midiLog').innerHTML = '';
    });
}

// Connect to MIDI
async function connectMidi() {
    const btn = document.getElementById('connectMidi');
    btn.disabled = true;
    btn.textContent = 'Connecting...';
    
    const success = await orbitaMidi.init();
    
    if (success) {
        btn.textContent = 'Reconnect';
    } else {
        btn.textContent = 'Connect Orbita';
        alert('Failed to connect to MIDI. Please ensure your Orbita controller is connected.');
    }
    
    btn.disabled = false;
}

// Update connection status
function updateConnectionStatus(connected) {
    const statusDot = document.querySelector('.status-dot');
    const statusText = document.getElementById('statusText');
    
    if (connected) {
        statusDot.classList.add('connected');
        statusText.textContent = 'Connected';
    } else {
        statusDot.classList.remove('connected');
        statusText.textContent = 'Disconnected';
    }
}

// Log MIDI messages
function logMidiMessage(logEntry) {
    const logContainer = document.getElementById('midiLog');
    const entry = document.createElement('div');
    entry.className = `log-entry ${logEntry.type}`;
    entry.textContent = `[${logEntry.time}] ${logEntry.message || 'Unknown message'}`;
    
    logContainer.appendChild(entry);
    
    // Auto-scroll to bottom
    logContainer.scrollTop = logContainer.scrollHeight;
    
    // Limit log entries to 100
    while (logContainer.children.length > 100) {
        logContainer.removeChild(logContainer.firstChild);
    }
}

// Load samples from server
async function loadSamples() {
    try {
        const response = await fetch('/api/samples');
        const sampleList = await response.json();
        
        samples = sampleList;
        displaySamples();
    } catch (error) {
        console.error('Failed to load samples:', error);
    }
}

// Display samples
function displaySamples() {
    const container = document.getElementById('samplesList');
    container.innerHTML = '';
    
    if (samples.length === 0) {
        container.innerHTML = '<p>No samples available. Upload some audio files to get started.</p>';
        return;
    }
    
    samples.forEach(sample => {
        const item = createFileItem(sample, 'sample');
        container.appendChild(item);
    });
}

// Load beats from server
async function loadBeats() {
    try {
        const response = await fetch('/api/beats');
        const beatList = await response.json();
        
        beats = beatList;
        displayBeats();
    } catch (error) {
        console.error('Failed to load beats:', error);
    }
}

// Display beats
function displayBeats() {
    const container = document.getElementById('beatsList');
    container.innerHTML = '';
    
    if (beats.length === 0) {
        container.innerHTML = '<p>No beats available. Upload or download some drum beats to get started.</p>';
        return;
    }
    
    beats.forEach(beat => {
        const item = createFileItem(beat, 'beat');
        container.appendChild(item);
    });
}

// Create file item element
function createFileItem(file, type) {
    const item = document.createElement('div');
    item.className = 'file-item';
    
    const nameSpan = document.createElement('span');
    nameSpan.className = 'file-name';
    nameSpan.textContent = file.name;
    
    const actions = document.createElement('div');
    actions.className = 'file-actions';
    
    const playBtn = document.createElement('button');
    playBtn.className = 'btn btn-primary';
    playBtn.textContent = 'Play';
    playBtn.onclick = () => playAudio(file.path, file.name);
    
    const assignBtn = document.createElement('button');
    assignBtn.className = 'btn btn-secondary';
    assignBtn.textContent = 'Assign to Pad';
    assignBtn.onclick = () => assignToPad(file.path);
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'btn btn-secondary';
    deleteBtn.textContent = 'Delete';
    deleteBtn.onclick = () => deleteFile(type === 'beat' ? 'beats' : 'samples', file.name);
    
    actions.appendChild(playBtn);
    actions.appendChild(assignBtn);
    actions.appendChild(deleteBtn);
    
    item.appendChild(nameSpan);
    item.appendChild(actions);
    
    return item;
}

// Play audio file
function playAudio(path, name) {
    const player = document.getElementById('audioPlayer');
    const currentlyPlaying = document.getElementById('currentlyPlaying');
    
    player.src = path;
    player.play();
    currentlyPlaying.textContent = `Playing: ${name}`;
    
    // Also play through Tone.js
    if (window.audioEngine) {
        window.audioEngine.playSample(path);
    }
}

// Assign sample to MIDI pad
function assignToPad(samplePath) {
    // This would assign the sample to a specific MIDI note
    // Implementation depends on how you want to map samples to pads
    console.log('Assigning sample to pad:', samplePath);
    alert('Sample assigned to next available pad. Trigger it with your Orbita controller!');
}

// Upload sample
async function uploadSample() {
    const fileInput = document.getElementById('sampleUpload');
    const file = fileInput.files[0];
    
    if (!file) {
        alert('Please select a file to upload');
        return;
    }
    
    const formData = new FormData();
    formData.append('audio', file);
    
    try {
        const response = await fetch('/upload/samples', {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (response.ok) {
            alert('Sample uploaded successfully!');
            loadSamples();
            fileInput.value = '';
        } else {
            alert('Failed to upload sample: ' + result.error);
        }
    } catch (error) {
        console.error('Upload error:', error);
        alert('Failed to upload sample');
    }
}

// Upload beat
async function uploadBeat() {
    const fileInput = document.getElementById('beatUpload');
    const file = fileInput.files[0];
    
    if (!file) {
        alert('Please select a file to upload');
        return;
    }
    
    const formData = new FormData();
    formData.append('audio', file);
    
    try {
        const response = await fetch('/upload/beats', {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (response.ok) {
            alert('Beat uploaded successfully!');
            loadBeats();
            fileInput.value = '';
        } else {
            alert('Failed to upload beat: ' + result.error);
        }
    } catch (error) {
        console.error('Upload error:', error);
        alert('Failed to upload beat');
    }
}

// Download beat from URL
async function downloadBeat() {
    const urlInput = document.getElementById('beatUrl');
    const nameInput = document.getElementById('beatName');
    
    const url = urlInput.value.trim();
    const name = nameInput.value.trim();
    
    if (!url || !name) {
        alert('Please enter both URL and name for the beat');
        return;
    }
    
    try {
        const response = await fetch('/api/download-beat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ url, name })
        });
        
        const result = await response.json();
        
        if (response.ok) {
            alert('Beat downloaded successfully!');
            loadBeats();
            urlInput.value = '';
            nameInput.value = '';
        } else {
            alert('Failed to download beat: ' + result.error);
        }
    } catch (error) {
        console.error('Download error:', error);
        alert('Failed to download beat');
    }
}

// Delete file
async function deleteFile(type, filename) {
    if (!confirm(`Are you sure you want to delete ${filename}?`)) {
        return;
    }
    
    try {
        const response = await fetch(`/api/${type}/${encodeURIComponent(filename)}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (response.ok) {
            alert('File deleted successfully!');
            if (type === 'beats') {
                loadBeats();
            } else {
                loadSamples();
            }
        } else {
            alert('Failed to delete file: ' + result.error);
        }
    } catch (error) {
        console.error('Delete error:', error);
        alert('Failed to delete file');
    }
}

// Start Tone.js audio context on user interaction
document.addEventListener('click', async () => {
    if (Tone.context.state !== 'running') {
        await Tone.start();
        console.log('Audio context started');
    }
}, { once: true });
