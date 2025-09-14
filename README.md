# ORBITA MIDI Player

Web-based MIDI controller for Playtronica Orbita DIY

## Features
- 🎵 Real-time MIDI control via Web MIDI API
- 🎨 Circular interface matching Orbita's design
- 🥁 Synthesized drum sounds (no downloads needed)
- 📱 Mobile-friendly interface
- 🎛️ Full control of motor, tracks, and sound assignments

## Live Demo
Visit: https://YOUR-USERNAME.github.io/orbita-midi-player/

## Quick Start

### For Users
1. Connect your Orbita DIY via USB
2. Open the website in Chrome/Edge/Opera
3. Click "Connect" to link your Orbita
4. Start making music!

### For Developers

#### Local Development
```bash
npm install
npm start
# Open http://localhost:3000
```

#### Deploy to GitHub Pages
```bash
# Create a new GitHub repository
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/orbita-midi-player.git
git push -u origin main

# Enable GitHub Pages in repository settings
# Select "Deploy from branch" -> main -> / (root)
```

## MIDI Implementation

Based on official Playtronica WebMidiOrbita:
- Motor: CC 36 (on/off), CC 37 (speed)
- Track 1-4: CC 20-23 (mute), CC 24-27 (length), CC 28-31 (velocity)
- Note mapping customizable via UI

## Browser Support
- ✅ Chrome
- ✅ Edge  
- ✅ Opera
- ❌ Firefox (no Web MIDI API)
- ❌ Safari (no Web MIDI API)

## License
MIT
