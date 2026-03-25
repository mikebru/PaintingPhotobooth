// DOM elements
const welcomeScreen = document.getElementById('welcome-screen');
const selectPaintingScreen = document.getElementById('select-painting-screen');
const cameraScreen = document.getElementById('camera-screen');
const previewScreen = document.getElementById('preview-screen');

const startBtn = document.getElementById('start-btn');
const backToWelcomeBtn = document.getElementById('back-to-welcome');
const backToSelectBtn = document.getElementById('back-to-select');
const captureBtn = document.getElementById('capture-btn');
const downloadBtn = document.getElementById('download-btn');
const tryAgainBtn = document.getElementById('try-again-btn');

const paintingsGrid = document.getElementById('paintings-grid');

const video = document.createElement('video'); // hidden video
video.playsInline = true;
video.muted = true;
video.autoplay = true;
const canvas = document.getElementById('canvas');
const liveCanvas = document.getElementById('live-canvas');
const liveContext = liveCanvas.getContext('2d');

const previewPaintingImg = document.getElementById('painting-img');
const previewFaceImg = document.getElementById('face-img');

const countdownEl = document.getElementById('countdown');
const flashEl = document.getElementById('flash');

let stream = null;
let paintingImg = null;
let animationId = null;

let selectedPainting = null;
let capturedImage = null;

// Painting data is loaded automatically from `paintings/manifest.json`.
// Note: Browsers cannot list folder contents directly without a server.
let paintings = {};

function titleFromSlug(slug) {
    return slug
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase());
}

function renderPaintingOptions() {
    if (!paintingsGrid) return;
    paintingsGrid.innerHTML = '';

    const entries = Object.entries(paintings);
    if (entries.length === 0) {
        const msg = document.createElement('p');
        msg.textContent = 'No paintings found. Add images to the paintings folder and update paintings/manifest.json.';
        paintingsGrid.appendChild(msg);
        return;
    }

    for (const [id, p] of entries) {
        const option = document.createElement('div');
        option.className = 'painting-option';
        option.dataset.painting = id;

        const img = document.createElement('img');
        img.src = p.src;
        img.alt = p.title || titleFromSlug(id);

        const label = document.createElement('p');
        label.textContent = p.title || titleFromSlug(id);

        option.appendChild(img);
        option.appendChild(label);

        option.addEventListener('click', () => {
            selectedPainting = id;
            showScreen(cameraScreen);
            startCamera();
        });

        paintingsGrid.appendChild(option);
    }
}

async function loadPaintingsManifest() {
    const res = await fetch('paintings/manifest.json', { cache: 'no-store' });
    if (!res.ok) {
        throw new Error(`Failed to load paintings manifest: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();

    // Expected formats:
    // 1) { "paintings": [{ "id": "mona-lisa", "src": "paintings/mona-lisa.png", "title": "Mona Lisa" }] }
    // 2) [{"id":...,"src":...}]
    const list = Array.isArray(data) ? data : data.paintings;
    if (!Array.isArray(list)) {
        throw new Error('Invalid manifest format.');
    }

    const map = {};
    for (const item of list) {
        if (!item || !item.id || !item.src) continue;
        map[item.id] = { src: item.src, title: item.title };
    }
    paintings = map;
    renderPaintingOptions();
}

// Screen transitions
function showScreen(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    screen.classList.add('active');
}

// Event listeners
startBtn.addEventListener('click', () => {
    showScreen(selectPaintingScreen);
});

backToWelcomeBtn.addEventListener('click', () => {
    showScreen(welcomeScreen);
});

// Load paintings and populate the grid
loadPaintingsManifest().catch(err => {
    console.error(err);
    alert('Could not load paintings list. Make sure paintings/manifest.json exists and you are running via a local web server.');
});

backToSelectBtn.addEventListener('click', () => {
    stopCamera();
    showScreen(selectPaintingScreen);
});

captureBtn.addEventListener('click', async () => {
    captureBtn.disabled = true;
    backToSelectBtn.disabled = true;
    try {
        await runCountdown(3);
        fireFlash();
        capturePhoto();
        stopCamera();
        showPreview();
    } finally {
        captureBtn.disabled = false;
        backToSelectBtn.disabled = false;
    }
});

tryAgainBtn.addEventListener('click', () => {
    showScreen(cameraScreen);
    startCamera();
});

downloadBtn.addEventListener('click', downloadImage);

// Camera functions
async function startCamera() {
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = stream;
        video.play();

        // Load painting
        paintingImg = new Image();
        paintingImg.crossOrigin = 'anonymous';
        paintingImg.onload = () => {
            liveCanvas.width = paintingImg.width;
            liveCanvas.height = paintingImg.height;
            startLivePreview();
        };
        const painting = paintings[selectedPainting];
        if (!painting) {
            throw new Error(`Unknown painting selection: ${selectedPainting}`);
        }
        paintingImg.src = painting.src;
    } catch (error) {
        console.error('Error accessing camera:', error);
        alert('Camera access denied or not available.');
    }
}

function stopCamera() {
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }
}

function startLivePreview() {
    function draw() {
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
            // 1) Draw camera behind, full-frame (cover)
            const cw = liveCanvas.width;
            const ch = liveCanvas.height;
            const vw = video.videoWidth;
            const vh = video.videoHeight;

            // "cover" scaling (like CSS background-size: cover)
            const scale = Math.max(cw / vw, ch / vh);
            const dw = vw * scale;
            const dh = vh * scale;
            const dx = (cw - dw) / 2;
            const dy = (ch - dh) / 2;

            liveContext.clearRect(0, 0, cw, ch);
            liveContext.drawImage(video, dx, dy, dw, dh);

            // 2) Draw the painting overlay on top (PNG with transparency)
            liveContext.drawImage(paintingImg, 0, 0);
        }
        animationId = requestAnimationFrame(draw);
    }
    draw();
}

function capturePhoto() {
    capturedImage = liveCanvas.toDataURL('image/png');
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function runCountdown(from) {
    if (!countdownEl) return;

    for (let i = from; i >= 1; i--) {
        countdownEl.textContent = String(i);
        countdownEl.classList.add('show');
        // a little pop
        await wait(650);
        countdownEl.classList.remove('show');
        await wait(150);
    }
    countdownEl.textContent = '';
}

function fireFlash() {
    if (!flashEl) return;
    flashEl.classList.remove('fire');
    // force reflow so animation retriggers
    void flashEl.offsetWidth;
    flashEl.classList.add('fire');
}

// Preview and composite
function showPreview() {
    // We already captured a full composite image (painting + clipped live face)
    previewPaintingImg.src = capturedImage;
    previewFaceImg.src = '';
    previewFaceImg.style.display = 'none';
    showScreen(previewScreen);
}

// Download function
function downloadImage() {
    // capturedImage is already a PNG data URL of the full composite
    const link = document.createElement('a');
    link.download = 'my-masterpiece.png';
    link.href = capturedImage;
    link.click();
}