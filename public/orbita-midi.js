// Orbita MIDI Controller Handler
class OrbitaMIDI {
    constructor() {
        this.midiAccess = null;
        this.midiInput = null;
        this.midiOutput = null;
        this.connected = false;
        this.currentChannel = 0; // 0-based (0 = channel 1)
        
        // Track states
        this.tracks = {
            1: { muted: false, noteLength: 250, velocity: 100, probability: 100 },
            2: { muted: false, noteLength: 250, velocity: 100, probability: 100 },
            3: { muted: false, noteLength: 250, velocity: 100, probability: 100 },
            4: { muted: false, noteLength: 250, velocity: 100, probability: 100 }
        };
        
        // Color to MIDI note mapping (default C major scale)
        this.colorNoteMap = {
            red: 60,    // C4
            orange: 62, // D4
            yellow: 64, // E4
            green: 65,  // F4
            cyan: 67,   // G4
            blue: 69,   // A4
            purple: 71  // B4
        };
        
        // Motor state
        this.motorRunning = false;
        this.motorSpeed = 64;
        
        // Looper state
        this.looperState = 'idle'; // idle, recording, playing
        this.looperRecording = [];
        this.looperStartTime = 0;
        
        // Callbacks
        this.onStatusChange = null;
        this.onMidiMessage = null;
        
        // CC mappings from official Orbita WebMidiOrbita repository
        this.CC_MOTOR_ON_OFF = 36;   // CC 36 for motor on/off
        this.CC_MOTOR_SPEED = 37;    // CC 37 for motor speed
        
        // Track on/off controls
        this.CC_TRACK1_MUTE = 20;    // Track 1 (R)
        this.CC_TRACK2_MUTE = 21;    // Track 2 (B)
        this.CC_TRACK3_MUTE = 22;    // Track 3 (I)
        this.CC_TRACK4_MUTE = 23;    // Track 4 (T)
        
        // Track velocity controls
        this.CC_TRACK1_VELOCITY = 28;
        this.CC_TRACK2_VELOCITY = 29;
        this.CC_TRACK3_VELOCITY = 30;
        this.CC_TRACK4_VELOCITY = 31;
        
        // Track note length controls
        this.CC_TRACK1_LENGTH = 24;
        this.CC_TRACK2_LENGTH = 25;
        this.CC_TRACK3_LENGTH = 26;
        this.CC_TRACK4_LENGTH = 27;
        
        // Track probability controls
        this.CC_TRACK1_PROBABILITY = 42;
        this.CC_TRACK2_PROBABILITY = 43;
        this.CC_TRACK3_PROBABILITY = 44;
        this.CC_TRACK4_PROBABILITY = 45;
    }
    
    async init() {
        try {
            // Request MIDI access
            this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
            
            // Setup MIDI ports
            this.setupMIDIPorts();
            
            // Listen for device changes
            this.midiAccess.onstatechange = (e) => {
                console.log('MIDI state change:', e.port.name, e.port.state);
                this.setupMIDIPorts();
            };
            
            return true;
        } catch (error) {
            console.error('Failed to initialize MIDI:', error);
            return false;
        }
    }
    
    setupMIDIPorts() {
        // Clear existing connections
        if (this.midiInput) {
            this.midiInput.onmidimessage = null;
        }
        
        // Find Orbita device
        let orbitaInput = null;
        let orbitaOutput = null;
        
        // Check inputs
        for (let input of this.midiAccess.inputs.values()) {
            console.log('MIDI Input:', input.name);
            if (input.name.toLowerCase().includes('orbita') || 
                input.name.toLowerCase().includes('playtronica')) {
                orbitaInput = input;
                break;
            }
        }
        
        // Check outputs
        for (let output of this.midiAccess.outputs.values()) {
            console.log('MIDI Output:', output.name);
            if (output.name.toLowerCase().includes('orbita') || 
                output.name.toLowerCase().includes('playtronica')) {
                orbitaOutput = output;
                break;
            }
        }
        
        // If no Orbita found, use first available MIDI device
        if (!orbitaInput && this.midiAccess.inputs.size > 0) {
            orbitaInput = this.midiAccess.inputs.values().next().value;
        }
        if (!orbitaOutput && this.midiAccess.outputs.size > 0) {
            orbitaOutput = this.midiAccess.outputs.values().next().value;
        }
        
        // Connect to MIDI devices
        if (orbitaInput) {
            this.midiInput = orbitaInput;
            this.midiInput.onmidimessage = this.handleMIDIMessage.bind(this);
            this.connected = true;
            console.log('Connected to MIDI input:', orbitaInput.name);
        }
        
        if (orbitaOutput) {
            this.midiOutput = orbitaOutput;
            console.log('Connected to MIDI output:', orbitaOutput.name);
        }
        
        // Update connection status
        if (this.onStatusChange) {
            this.onStatusChange(this.connected);
        }
    }
    
    handleMIDIMessage(message) {
        const [status, data1, data2] = message.data;
        const command = status >> 4;
        const channel = status & 0x0F;
        
        // Log all incoming MIDI for debugging
        console.log('MIDI IN:', {
            status: '0x' + status.toString(16),
            data1: data1,
            data2: data2,
            command: command,
            channel: channel + 1
        });
        
        // Handle System messages - these might be from Orbita's internal timing
        if (status >= 0xF0) {
            // Log system messages but don't act on them
            // Motor control is via CC 36/37, not System Real-time
            if (status === 0xFC) {
                console.log('System Stop (0xFC) - timing/sync message');
            } else if (status === 0xFA) {
                console.log('System Start (0xFA) - timing/sync message');
            } else if (status === 0xFB) {
                console.log('System Continue (0xFB) - timing/sync message');
            } else {
                console.log('System message:', '0x' + status.toString(16));
            }
            return; // Don't process system messages as regular MIDI
        }
        
        // Log MIDI message
        let logEntry = {
            time: new Date().toLocaleTimeString(),
            status: status,
            data1: data1,
            data2: data2,
            type: ''
        };
        
        // Parse MIDI message types
        switch (command) {
            case 9: // Note On
                if (data2 > 0) {
                    logEntry.type = 'note-on';
                    logEntry.message = `Note On: ${this.noteNumberToName(data1)} Velocity: ${data2} Channel: ${channel + 1}`;
                    this.handleNoteOn(channel, data1, data2);
                } else {
                    // Velocity 0 is treated as Note Off
                    logEntry.type = 'note-off';
                    logEntry.message = `Note Off: ${this.noteNumberToName(data1)} Channel: ${channel + 1}`;
                    this.handleNoteOff(channel, data1);
                }
                break;
                
            case 8: // Note Off
                logEntry.type = 'note-off';
                logEntry.message = `Note Off: ${this.noteNumberToName(data1)} Channel: ${channel + 1}`;
                this.handleNoteOff(channel, data1);
                break;
                
            case 11: // Control Change
                logEntry.type = 'cc';
                logEntry.message = `CC ${data1}: ${data2} Channel: ${channel + 1}`;
                this.handleControlChange(channel, data1, data2);
                break;
                
            case 14: // Pitch Bend
                logEntry.type = 'pitch-bend';
                const bendValue = (data2 << 7) | data1;
                logEntry.message = `Pitch Bend: ${bendValue} Channel: ${channel + 1}`;
                break;
        }
        
        // Trigger callback
        if (this.onMidiMessage) {
            this.onMidiMessage(logEntry);
        }
    }
    
    handleNoteOn(channel, note, velocity) {
        // NOTE: Orbita buttons DO NOT send Note On messages
        // The motor control is via 0xFC System Real-time message
        // Note 56 (G#3) is from purple magnets passing under sensors, not buttons!
        
        // Check if this matches any of our color mappings
        const color = this.getColorFromNote(note);
        if (color) {
            // Determine which track based on octave
            const octave = Math.floor(note / 12);
            const trackNumber = Math.min(4, Math.max(1, octave - 3)); // Octaves 3-6 map to tracks 1-4
            
            if (!this.tracks[trackNumber].muted) {
                // Apply probability
                if (Math.random() * 100 <= this.tracks[trackNumber].probability) {
                    // Play the note with track settings
                    this.playNote(note, this.tracks[trackNumber].velocity, this.tracks[trackNumber].noteLength);
                }
            }
        }
        
        // Record for looper if recording
        if (this.looperState === 'recording') {
            this.recordLooperEvent('noteOn', { channel, note, velocity });
        }
    }
    
    handleNoteOff(channel, note) {
        // Record for looper if recording
        if (this.looperState === 'recording') {
            this.recordLooperEvent('noteOff', { channel, note });
        }
    }
    
    handleControlChange(channel, cc, value) {
        // Handle track mutes
        if (cc >= this.CC_TRACK1_MUTE && cc <= this.CC_TRACK4_MUTE) {
            const trackNum = cc - this.CC_TRACK1_MUTE + 1;
            this.tracks[trackNum].muted = value > 63;
        }
        
        // Handle track velocities
        else if (cc >= this.CC_TRACK1_VELOCITY && cc <= this.CC_TRACK4_VELOCITY) {
            const trackNum = cc - this.CC_TRACK1_VELOCITY + 1;
            this.tracks[trackNum].velocity = value;
        }
        
        // Handle track note lengths
        else if (cc >= this.CC_TRACK1_LENGTH && cc <= this.CC_TRACK4_LENGTH) {
            const trackNum = cc - this.CC_TRACK1_LENGTH + 1;
            this.tracks[trackNum].noteLength = Math.floor((value / 127) * 1000);
        }
        
        // Handle track probabilities
        else if (cc >= this.CC_TRACK1_PROBABILITY && cc <= this.CC_TRACK4_PROBABILITY) {
            const trackNum = cc - this.CC_TRACK1_PROBABILITY + 1;
            this.tracks[trackNum].probability = Math.floor((value / 127) * 100);
        }
        
        // Handle motor speed
        else if (cc === this.CC_MOTOR_SPEED) {
            this.motorSpeed = value;
        }
        
        // Record for looper if recording
        if (this.looperState === 'recording') {
            this.recordLooperEvent('cc', { channel, cc, value });
        }
    }
    
    // Send MIDI message
    sendMIDI(status, data1, data2) {
        if (this.midiOutput) {
            const message = data2 !== undefined ? [status, data1, data2] : [status, data1];
            this.midiOutput.send(message);
            console.log('MIDI sent:', message.map(b => '0x' + b.toString(16).padStart(2, '0')).join(' '));
        } else {
            console.warn('No MIDI output available');
        }
    }
    
    // Send Note On
    sendNoteOn(note, velocity = 100, channel = null) {
        const ch = channel !== null ? channel : this.currentChannel;
        this.sendMIDI(0x90 | ch, note, velocity);
    }
    
    // Send Note Off
    sendNoteOff(note, channel = null) {
        const ch = channel !== null ? channel : this.currentChannel;
        this.sendMIDI(0x80 | ch, note, 0);
    }
    
    // Send Control Change
    sendCC(cc, value, channel = null) {
        const ch = channel !== null ? channel : this.currentChannel;
        this.sendMIDI(0xB0 | ch, cc, value);
    }
    
    // Mute/unmute track
    toggleTrackMute(trackNumber) {
        if (this.tracks[trackNumber]) {
            this.tracks[trackNumber].muted = !this.tracks[trackNumber].muted;
            const cc = this.CC_TRACK1_MUTE + trackNumber - 1;
            this.sendCC(cc, this.tracks[trackNumber].muted ? 127 : 0);
            
            // Update UI
            if (window.updateTrackMuteUI) {
                window.updateTrackMuteUI(trackNumber, this.tracks[trackNumber].muted);
            }
            
            console.log(`Track ${trackNumber} ${this.tracks[trackNumber].muted ? 'muted' : 'unmuted'}`);
            return this.tracks[trackNumber].muted;
        }
        return false;
    }
    
    // Update track parameter
    updateTrackParam(trackNumber, param, value) {
        if (this.tracks[trackNumber]) {
            this.tracks[trackNumber][param] = value;
            
            // Send appropriate CC message
            let cc;
            let ccValue = value;
            
            switch(param) {
                case 'velocity':
                    cc = this.CC_TRACK1_VELOCITY + trackNumber - 1;
                    break;
                case 'noteLength':
                    cc = this.CC_TRACK1_LENGTH + trackNumber - 1;
                    ccValue = Math.floor((value / 1000) * 127);
                    break;
                case 'probability':
                    cc = this.CC_TRACK1_PROBABILITY + trackNumber - 1;
                    ccValue = Math.floor((value / 100) * 127);
                    break;
            }
            
            if (cc) {
                this.sendCC(cc, ccValue);
            }
        }
    }
    
    // Motor control - Using official Orbita CC mappings
    toggleMotor() {
        this.motorRunning = !this.motorRunning;
        const value = this.motorRunning ? 127 : 1;
        
        // Send CC 36 for motor on/off (127 = on, 1 = off)
        this.sendCC(this.CC_MOTOR_ON_OFF, value);
        
        // If turning on, also send current speed
        if (this.motorRunning) {
            this.sendCC(this.CC_MOTOR_SPEED, this.motorSpeed);
        }
        
        console.log(`Motor ${this.motorRunning ? 'ON' : 'OFF'} (CC36=${value}, CC37=${this.motorSpeed})`);
        
        // Update UI
        if (window.updateMotorUI) {
            window.updateMotorUI(this.motorRunning);
        }
        
        return this.motorRunning;
    }
    
    setMotorSpeed(speed) {
        this.motorSpeed = Math.max(0, Math.min(127, speed));
        // Send speed CC regardless of motor state (Orbita will use it when motor starts)
        this.sendCC(this.CC_MOTOR_SPEED, this.motorSpeed);
        console.log(`Motor speed set to ${this.motorSpeed}`);
    }
    
    // Looper control
    toggleLooper() {
        switch(this.looperState) {
            case 'idle':
                // Start recording
                this.looperState = 'recording';
                this.looperRecording = [];
                this.looperStartTime = Date.now();
                console.log('Looper: Started recording');
                break;
                
            case 'recording':
                // Stop recording and start playback
                this.looperState = 'playing';
                this.playLooperRecording();
                console.log('Looper: Started playback');
                break;
                
            case 'playing':
                // Stop playback
                this.looperState = 'idle';
                this.stopLooperPlayback();
                console.log('Looper: Stopped');
                break;
        }
        
        // Update UI
        if (window.updateLooperUI) {
            window.updateLooperUI(this.looperState);
        }
        
        return this.looperState;
    }
    
    recordLooperEvent(type, data) {
        if (this.looperState === 'recording') {
            this.looperRecording.push({
                time: Date.now() - this.looperStartTime,
                type: type,
                data: data
            });
        }
    }
    
    playLooperRecording() {
        // Implementation would replay recorded events with timing
        console.log('Playing looper recording with', this.looperRecording.length, 'events');
    }
    
    stopLooperPlayback() {
        // Stop any ongoing looper playback
        console.log('Stopping looper playback');
    }
    
    // Set MIDI channel
    setMIDIChannel(channel) {
        this.currentChannel = Math.max(0, Math.min(15, channel - 1)); // Convert to 0-based
    }
    
    // Update color to note mapping
    updateColorNoteMapping(color, note) {
        if (this.colorNoteMap.hasOwnProperty(color)) {
            this.colorNoteMap[color] = note;
        }
    }
    
    // Helper functions
    getColorFromNote(note) {
        const noteInOctave = note % 12;
        for (let [color, mappedNote] of Object.entries(this.colorNoteMap)) {
            if (mappedNote % 12 === noteInOctave) {
                return color;
            }
        }
        return null;
    }
    
    noteNumberToName(noteNumber) {
        const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const octave = Math.floor(noteNumber / 12) - 1;
        const noteName = notes[noteNumber % 12];
        return `${noteName}${octave}`;
    }
    
    playNote(note, velocity, duration) {
        // This would trigger the actual sound playback
        // Using Tone.js or Web Audio API
        if (window.audioEngine) {
            window.audioEngine.playNote(note, velocity, duration);
        }
    }
    
    // Save settings to device
    saveSettingsToDevice() {
        // Send SysEx message to save current settings to Orbita
        // Implementation depends on Orbita's SysEx specification
        console.log('Saving settings to Orbita device...');
    }
    
    // Disconnect
    disconnect() {
        if (this.midiInput) {
            this.midiInput.onmidimessage = null;
            this.midiInput = null;
        }
        if (this.midiOutput) {
            this.midiOutput = null;
        }
        this.connected = false;
        
        if (this.onStatusChange) {
            this.onStatusChange(false);
        }
    }
}

// Export for use in main app
window.OrbitaMIDI = OrbitaMIDI;
