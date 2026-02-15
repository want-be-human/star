// Global variables
let scaleLevel = 1.0; // Target scale (controlled by hand)
let currentScale = 1.0; // Smoothed scale
let chaosFactor = 0.0; // 0 to 1

// Setup Scene
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.0005); // Deep space fog

// Interaction variables
let targetRotationX = 0;
let targetRotationY = 0;

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.z = 180; // Slightly closer initial view
camera.position.y = 60;
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.getElementById('canvas-container').appendChild(renderer.domElement);

// Post-processing could be added here (Bloom), but standard shader glow is often enough for performance/cleanliness balance.
// Given "Extreme visuals" request, let's stick to efficient high-particle count shader logic first.

// --- Particle System Generation ---

const PARTICLE_COUNT = 500000; // Increased count for denser look like the image
const CORE_RADIUS = 50; // Larger core
const RING_INNER = 70; // Tighter gap
const RING_OUTER = 100; // Slightly more compact ring system

// Geometry data
const positions = new Float32Array(PARTICLE_COUNT * 3);
const colors = new Float32Array(PARTICLE_COUNT * 3);
const sizes = new Float32Array(PARTICLE_COUNT);
const orbitSpeeds = new Float32Array(PARTICLE_COUNT);
const orbitRadius = new Float32Array(PARTICLE_COUNT);
const randomOffsets = new Float32Array(PARTICLE_COUNT);

// Updated colors to match the beige/sandy reference image
// Darker particles requested: Reducing intensity values slightly
const colorCore = new THREE.Color(0xccaa77); // Stronger, deeper gold/brown
const colorRingInner = new THREE.Color(0xaa9988); // Darker beige/sand
const colorRingOuter = new THREE.Color(0x667788); // Darker blue-grey

for (let i = 0; i < PARTICLE_COUNT; i++) {
    let x, y, z, r, g, b, speed, radius;

    // Distribute particles: 30% core, 70% rings
    if (Math.random() < 0.3) {
        // CORE (Sphere)
        // Random point in sphere
        const phi = Math.acos(-1 + (2 * Math.random()));
        const theta = Math.sqrt(PARTICLE_COUNT * Math.PI) * phi;
        const r_sphere = CORE_RADIUS * Math.cbrt(Math.random()); // Consistent density

        x = r_sphere * Math.cos(theta) * Math.sin(phi);
        y = r_sphere * Math.sin(theta) * Math.sin(phi);
        z = r_sphere * Math.cos(phi);

        r = colorCore.r;
        g = colorCore.g;
        b = colorCore.b;
        
        radius = 0; // Core doesn't orbit in the same Keplerian ring way, handled as entity
        speed = 0.2; // Slow rotation
        sizes[i] = 2.0 + Math.random() * 2.0;

    } else {
        // RINGS (Disc)
        // Keplerian distribution
        const angle = Math.random() * Math.PI * 2;
        // Distribute distance - bias slightly towards inner for visual punch
        const distNorm = Math.pow(Math.random(), 0.8); 
        radius = RING_INNER + distNorm * (RING_OUTER - RING_INNER);

        x = Math.cos(angle) * radius;
        z = Math.sin(angle) * radius;
        y = (Math.random() - 0.5) * 1.5; // Very thin rings

        // Mix colors based on radius
        const mixRatio = (radius - RING_INNER) / (RING_OUTER - RING_INNER);
        r = THREE.MathUtils.lerp(colorRingInner.r, colorRingOuter.r, mixRatio);
        g = THREE.MathUtils.lerp(colorRingInner.g, colorRingOuter.g, mixRatio);
        b = THREE.MathUtils.lerp(colorRingInner.b, colorRingOuter.b, mixRatio);

        // Kepler's 3rd Law approx: v ~ 1/sqrt(r)
        // Speed scaling factor (slowed down for graceful ring rotation)
        speed = 5.0 / Math.sqrt(radius); 
        sizes[i] = 1.0 + Math.random() * 3.0; // Variable dust size
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;

    orbitSpeeds[i] = speed;
    orbitRadius[i] = radius;
    randomOffsets[i] = Math.random() * 100.0;
}

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setAttribute('customColor', new THREE.BufferAttribute(colors, 3));
geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
geometry.setAttribute('orbitSpeed', new THREE.BufferAttribute(orbitSpeeds, 1));
geometry.setAttribute('orbitRadius', new THREE.BufferAttribute(orbitRadius, 1));
geometry.setAttribute('randomOffset', new THREE.BufferAttribute(randomOffsets, 1));

const material = new THREE.ShaderMaterial({
    uniforms: {
        color: { value: new THREE.Color(0xffffff) },
        time: { value: 0.0 },
        scaleFactor: { value: 1.0 },
        chaosLevel: { value: 0.0 }
    },
    vertexShader: document.getElementById('vertexshader').textContent,
    fragmentShader: document.getElementById('fragmentshader').textContent,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    transparent: true
});

const particleSystem = new THREE.Points(geometry, material);
scene.add(particleSystem);

// --- Background Starfield ---
// Create a secondary particle system for distant stars to add depth
const bgParticlesCount = 5000;
const bgGeometry = new THREE.BufferGeometry();
const bgPositions = new Float32Array(bgParticlesCount * 3);
const bgColors = new Float32Array(bgParticlesCount * 3);

for (let i = 0; i < bgParticlesCount; i++) {
    // Distribute stars in a large sphere (radius 600 - 1500)
    const r = 600 + Math.random() * 900;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);

    bgPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    bgPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    bgPositions[i * 3 + 2] = r * Math.cos(phi);

    // Star colors: mostly white, some blue/red tint
    const starType = Math.random();
    let col = new THREE.Color();
    if (starType > 0.9) col.setHex(0xccccff); // Blue-ish
    else if (starType > 0.7) col.setHex(0xffddcc); // Red-ish
    else col.setHex(0xffffff); // White

    bgColors[i * 3] = col.r;
    bgColors[i * 3 + 1] = col.g;
    bgColors[i * 3 + 2] = col.b;
}

bgGeometry.setAttribute('position', new THREE.BufferAttribute(bgPositions, 3));
bgGeometry.setAttribute('color', new THREE.BufferAttribute(bgColors, 3));

const bgMaterial = new THREE.PointsMaterial({
    vertexColors: true,
    size: 1.5,
    sizeAttenuation: true, // Stars get smaller further away
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending
});

const starField = new THREE.Points(bgGeometry, bgMaterial);
scene.add(starField);

// --- Solar System Neighbors ---
// Add a few planets to simulate the solar system depth
const planets = [];
const planetGroup = new THREE.Group();
scene.add(planetGroup);

// Add a central light source (Sun)
const sunLight = new THREE.PointLight(0xffffff, 1.5, 2000);
scene.add(sunLight);

// Add ambient light for fill
const ambientLight = new THREE.AmbientLight(0x404040, 0.5); // Soft white light
scene.add(ambientLight);

function createPlanet(size, color, dist, speed, zOffset, isEmissive) {
    const geometry = new THREE.SphereGeometry(size, 64, 64);
    
    let material;
    if (isEmissive) {
         // Sun needs to be bright and ignore shadows
         material = new THREE.MeshBasicMaterial({ 
            color: color,
        });
    } else {
        // Planets reflect light
        material = new THREE.MeshStandardMaterial({ 
            color: color,
            roughness: 0.7,
            metalness: 0.1,
        });
    }

    const mesh = new THREE.Mesh(geometry, material);
    
    // Random start angle
    const angle = Math.random() * Math.PI * 2;
    
    // Store orbital parameters
    mesh.userData = { 
        dist: dist, 
        speed: speed, 
        angle: angle, 
        zOffset: zOffset,
        initialY: (Math.random() - 0.5) * 50 
    };
    
    // Set initial position
    mesh.position.x = Math.cos(angle) * dist;
    mesh.position.z = Math.sin(angle) * dist + zOffset;
    mesh.position.y = mesh.userData.initialY;

    planetGroup.add(mesh);
    planets.push(mesh);
}

// Distant Sun (Bright giant star visual)
// We add it back to the planet group system
createPlanet(40, 0xffaa00, 600, 0.05, -200, true); 

// Mars-like (Red, smaller)
createPlanet(4, 0xff4422, 250, 0.3, 50, false);

// Jupiter-like (Tan, large)
createPlanet(12, 0xdcb178, 400, 0.1, -80, false);

// Blue/Neptune
createPlanet(7, 0x4466ff, 350, 0.15, 100, false);


// --- Animation Loop ---

const clock = new THREE.Clock();
let time = 0;

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    time += delta * 0.3; // Slower global time for graceful rotation

    // Smooth physics/transition logic
    // Interpolate scale towards target using exponential smoothing
    // Higher factor = more responsive but still silky smooth
    const scaleLerpFactor = 1.0 - Math.pow(0.001, delta * 3.0); // Frame-rate independent smooth
    currentScale += (scaleLevel - currentScale) * scaleLerpFactor;

    // Calculate Chaos
    // Requirement: "When scale is fast/large (near screen), chaos ensues"
    // Let's say max scale is 3.0. When > 2.0, chaos ramps up.
    const chaosThreshold = 2.0;
    let targetChaos = 0;
    
    if (currentScale > chaosThreshold) {
        targetChaos = (currentScale - chaosThreshold) / (3.5 - chaosThreshold); // Normalize 0-1
        targetChaos = Math.min(targetChaos, 1.0); // Cap at 1
    }
    
    // Add jitter to chaos for "white noise" feel
    if (targetChaos > 0.1) {
       // Oscillate chaos slightly for "flickering" reality
       targetChaos += (Math.random() - 0.5) * 0.1;
    }

    chaosFactor += (targetChaos - chaosFactor) * 0.1; // Smooth transition

    // Update Uniforms
    material.uniforms.time.value = time;
    material.uniforms.scaleFactor.value = currentScale;
    material.uniforms.chaosLevel.value = Math.max(0, chaosFactor);

    // Rotate the whole system - silky smooth view tracking
    // Frame-rate independent exponential smoothing for rotation
    const rotLerpFactor = 1.0 - Math.pow(0.0001, delta * 2.0);
    particleSystem.rotation.x += (targetRotationX - particleSystem.rotation.x) * rotLerpFactor;
    particleSystem.rotation.y += (targetRotationY - particleSystem.rotation.y) * rotLerpFactor;
    
    // Add subtle constant rotation
    particleSystem.rotation.z = Math.cos(time * 0.05) * 0.1;

    // Slowly rotate background stars for parallax/feeling of vastness
    starField.rotation.y = time * 0.02;

    // Update Planets
    planets.forEach(p => {
        p.userData.angle += p.userData.speed * delta * 0.1; // Slower Orbit
        p.position.x = Math.cos(p.userData.angle) * p.userData.dist;
        p.position.z = Math.sin(p.userData.angle) * p.userData.dist + p.userData.zOffset;
    });

    renderer.render(scene, camera);
}

animate();

// --- Input Handling & MediaPipe ---

const videoElement = document.getElementsByClassName('input_video')[0];
const handStatus = document.getElementById('hand-status');

function onResults(results) {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        handStatus.innerText = "已检测到手势";
        handStatus.style.color = "#4fd";
        handStatus.style.borderColor = "#4fd";

        const landmarks = results.multiHandLandmarks[0];
        const wrist = landmarks[0];
        
        // 1. Perspective Control (Head Tracking via Hand Position)
        // Map wrist position (0-1) to rotation angles
        // x: 0(left) -> 1(right). We want to rotate Y axis.
        // y: 0(top) -> 1(bottom). We want to rotate X axis.
        
        // Map 0..1 to -0.5..0.5 radians (approx -30 to 30 degrees)
        const rotXRange = 0.8;
        const rotYRange = 1.0;
        
        // Invert X input for natural "drag" feel, or follow? Let's follow.
        // Moving hand right (x increase) -> rotate scene to look at right side (rotate Y positive? or negative?)
        // Let's map directly:
        targetRotationY = (wrist.x - 0.5) * rotYRange; 
        targetRotationX = (wrist.y - 0.5) * rotXRange + 0.3; // +0.3 to keep a slight tilt view by default

        // 2. Zoom/Chaos Control
        const tip8 = landmarks[8];
        const tip12 = landmarks[12];
        const tip16 = landmarks[16];
        const tip20 = landmarks[20];

        // Euclidean simpler distance check (Z is ignored for simple 2D openness check usually, but let's key off 3D world landmarks if available or screen coords)
        // Using screen coords (x,y) is reliable enough for gesture "shape".
        
        const dist = (p1, p2) => Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
        
        const d8 = dist(wrist, tip8);
        const d12 = dist(wrist, tip12);
        const d16 = dist(wrist, tip16);
        const d20 = dist(wrist, tip20);
        
        const avgDist = (d8 + d12 + d16 + d20) / 4;
        
        // Thresholds (empirically roughly 0.2 - 0.4 for open, < 0.2 for closed)
        // We map avgDist to Scale Level.
        // Needs calibration but let's try mapping:
        // Closed (0.15) -> Scale 0.5 (Far/Small)
        // Open (0.4) -> Scale 3.5 (Close/Explosion)
        
        const minInput = 0.15;
        const maxInput = 0.45;
        
        // Clamping and mapping
        let normalized = (avgDist - minInput) / (maxInput - minInput);
        if (normalized < 0) normalized = 0;
        if (normalized > 1) normalized = 1;

        // Target Scale mapping: small(0.4) to huge(6.0)
        // Adjust these values to match the visual reference (Small planet -> Full screen immersion)
        scaleLevel = 0.4 + normalized * 1.5;

    } else {
        handStatus.innerText = "寻找手势...";
        handStatus.style.color = "rgba(255,255,255,0.8)";
        handStatus.style.borderColor = "rgba(255,255,255,0.1)";
        // If no hand, drift back to neutral scale
        scaleLevel = 1.0;
    }
}

const hands = new Hands({locateFile: (file) => {
    return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
}});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

hands.onResults(onResults);

// Camera Setup
const cameraUtils = new Camera(videoElement, {
    onFrame: async () => {
        await hands.send({image: videoElement});
    },
    width: 640,
    height: 480
});

// Start Camera
cameraUtils.start().catch(err => {
    console.error("Camera error:", err);
    handStatus.innerText = "无法访问摄像头";
    handStatus.style.color = "red";
});

// --- Window Resize ---
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    material.uniforms.scaleFactor.value = currentScale; // Refresh uniform triggers if needed
});

// --- Fullscreen UI ---
document.getElementById('fullscreen-btn').addEventListener('click', () => {
    if (!document.fullscreenElement) {
        document.body.requestFullscreen().catch(err => {
            alert(`Error attempting to enable full-screen mode: ${err.message} (${err.name})`);
        });
    } else {
        document.exitFullscreen();
    }
});