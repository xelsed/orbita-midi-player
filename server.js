const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Sample pack URLs for preloading
const SAMPLE_PACKS = {
    'retro-drums': [
        { name: 'kick-808.wav', url: 'https://freesound.org/data/previews/171/171104_2394245-lq.mp3' },
        { name: 'snare-808.wav', url: 'https://freesound.org/data/previews/209/209874_3797507-lq.mp3' },
        { name: 'hihat-808.wav', url: 'https://freesound.org/data/previews/250/250530_3756348-lq.mp3' },
        { name: 'clap-808.wav', url: 'https://freesound.org/data/previews/208/208871_3767451-lq.mp3' }
    ],
    'synth-leads': [
        { name: 'synth-lead1.wav', url: 'https://freesound.org/data/previews/33/33637_351810-lq.mp3' },
        { name: 'synth-bass.wav', url: 'https://freesound.org/data/previews/49/49658_351810-lq.mp3' },
        { name: 'synth-pad.wav', url: 'https://freesound.org/data/previews/151/151917_2780531-lq.mp3' }
    ],
    'percussion': [
        { name: 'conga.wav', url: 'https://freesound.org/data/previews/200/200443_3770813-lq.mp3' },
        { name: 'cowbell.wav', url: 'https://freesound.org/data/previews/99/99767_1676145-lq.mp3' },
        { name: 'tambourine.wav', url: 'https://freesound.org/data/previews/166/166184_2092356-lq.mp3' }
    ]
};

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use('/samples', express.static('samples'));
app.use('/beats', express.static('beats'));

// Create directories if they don't exist
const dirs = ['samples', 'beats', 'public'];
dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
});

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadType = req.params.type || 'samples';
        const dir = uploadType === 'beats' ? 'beats' : 'samples';
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        const allowedTypes = /wav|mp3|ogg|m4a|flac|aiff/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype || extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only audio files are allowed'));
        }
    }
});

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Upload audio sample
app.post('/upload/:type', upload.single('audio'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    
    res.json({
        message: 'File uploaded successfully',
        filename: req.file.filename,
        path: `/${req.params.type}/${req.file.filename}`
    });
});

// Get list of samples
app.get('/api/samples', (req, res) => {
    const samplesDir = path.join(__dirname, 'samples');
    
    fs.readdir(samplesDir, (err, files) => {
        if (err) {
            return res.status(500).json({ error: 'Unable to scan directory' });
        }
        
        const audioFiles = files.filter(file => {
            const ext = path.extname(file).toLowerCase();
            return ['.wav', '.mp3', '.ogg', '.m4a', '.flac', '.aiff'].includes(ext);
        });
        
        res.json(audioFiles.map(file => ({
            name: file,
            path: `/samples/${file}`
        })));
    });
});

// Get list of beats
app.get('/api/beats', (req, res) => {
    const beatsDir = path.join(__dirname, 'beats');
    
    fs.readdir(beatsDir, (err, files) => {
        if (err) {
            return res.status(500).json({ error: 'Unable to scan directory' });
        }
        
        const audioFiles = files.filter(file => {
            const ext = path.extname(file).toLowerCase();
            return ['.wav', '.mp3', '.ogg', '.m4a', '.flac', '.aiff'].includes(ext);
        });
        
        res.json(audioFiles.map(file => ({
            name: file,
            path: `/beats/${file}`
        })));
    });
});

// Download drum beats from external sources
app.post('/api/download-beat', async (req, res) => {
    const { url, name } = req.body;
    
    if (!url || !name) {
        return res.status(400).json({ error: 'URL and name are required' });
    }
    
    try {
        const response = await axios({
            method: 'GET',
            url: url,
            responseType: 'stream'
        });
        
        const filename = `${name}-${Date.now()}.mp3`;
        const filepath = path.join(__dirname, 'beats', filename);
        const writer = fs.createWriteStream(filepath);
        
        response.data.pipe(writer);
        
        writer.on('finish', () => {
            res.json({
                message: 'Beat downloaded successfully',
                filename: filename,
                path: `/beats/${filename}`
            });
        });
        
        writer.on('error', (err) => {
            console.error('Download error:', err);
            res.status(500).json({ error: 'Failed to download beat' });
        });
    } catch (error) {
        console.error('Download error:', error);
        res.status(500).json({ error: 'Failed to download beat' });
    }
});

// Delete sample or beat
app.delete('/api/:type/:filename', (req, res) => {
    const { type, filename } = req.params;
    const dir = type === 'beats' ? 'beats' : 'samples';
    const filepath = path.join(__dirname, dir, filename);
    
    fs.unlink(filepath, (err) => {
        if (err) {
            return res.status(500).json({ error: 'Failed to delete file' });
        }
        res.json({ message: 'File deleted successfully' });
    });
});

// Get available sample packs
app.get('/api/sample-packs', (req, res) => {
    res.json(Object.keys(SAMPLE_PACKS));
});

// Download sample pack
app.post('/api/download-pack', async (req, res) => {
    const { packName } = req.body;
    
    if (!SAMPLE_PACKS[packName]) {
        return res.status(400).json({ error: 'Invalid pack name' });
    }
    
    const pack = SAMPLE_PACKS[packName];
    const downloaded = [];
    const failed = [];
    
    for (const sample of pack) {
        try {
            const response = await axios({
                method: 'GET',
                url: sample.url,
                responseType: 'stream'
            });
            
            const filepath = path.join(__dirname, 'samples', `${packName}-${sample.name}`);
            const writer = fs.createWriteStream(filepath);
            
            response.data.pipe(writer);
            
            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });
            
            downloaded.push(sample.name);
        } catch (error) {
            console.error(`Failed to download ${sample.name}:`, error.message);
            failed.push(sample.name);
        }
    }
    
    res.json({
        message: `Pack ${packName} downloaded`,
        downloaded,
        failed
    });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser to use the Orbita MIDI Player`);
});
