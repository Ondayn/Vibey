const canvas = document.querySelector("#playground");
const cursor = document.querySelector("#cursor");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("This browser does not support the canvas needed for the playground.");
}

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const palette = [184, 205, 258, 284, 326, 42, 151];
const emoji = ["✨", "💖", "🌙", "🦋", "🌸", "⭐", "🫧"];
const texturePresets = ["grain", "star-dust", "nebula", "wave-lines"];
const noteZones = [
  { note: "C4", midi: 60 },
  { note: "D4", midi: 62 },
  { note: "E4", midi: 64 },
  { note: "G4", midi: 67 },
  { note: "A4", midi: 69 },
];
const instrumentAnchors = [
  { note: "C4", midi: 60 },
  { note: "E4", midi: 64 },
  { note: "A4", midi: 69 },
];
const natureSamples = [
  "assets/audio/nature/starling-chirp.mp3",
  "assets/audio/nature/bird-chirp.mp3",
  "assets/audio/nature/water-drops.mp3",
];
const percussionSamples = [
  "assets/audio/percussion/granulized-hit.mp3",
  "assets/audio/percussion/metal-sheet-hit.mp3",
  "assets/audio/percussion/open-bongo.mp3",
  "assets/audio/percussion/deep-shaker.mp3",
  "assets/audio/percussion/bottle-hit.mp3",
];
const particles = [];
const maxCanvasPixels = 2_500_000;
const holdThreshold = 360;
const holdFadeDuration = 0.65;

let width = 0;
let height = 0;
let pixelRatio = 1;
let animationFrame = 0;
let previousFrameTime = 0;
let previousPointer = null;
let audioContext = null;
let audioMasterGain = null;
let soundEnabled = true;
let audioSupportWarningShown = false;
let pointerPress = null;
let holdEffect = null;
const sampleBuffers = new Map();
const sampleLoads = new Map();

document.body.dataset.texture = randomItem(texturePresets);

function random(min, max) {
  return min + Math.random() * (max - min);
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function randomColor() {
  const hue = randomItem(palette) + random(-8, 8);
  return `hsl(${hue} 100% ${random(70, 84)}%)`;
}

function resizeCanvas() {
  const nextWidth = window.innerWidth;
  const nextHeight = window.innerHeight;
  if (width > 0 && height > 0) {
    const scaleX = nextWidth / width;
    const scaleY = nextHeight / height;
    if (holdEffect) {
      holdEffect.x *= scaleX;
      holdEffect.y *= scaleY;
      for (const point of holdEffect.points) {
        point.x *= scaleX;
        point.y *= scaleY;
      }
    }
    if (pointerPress) {
      pointerPress.x *= scaleX;
      pointerPress.y *= scaleY;
    }
  }
  width = nextWidth;
  height = nextHeight;
  pixelRatio = Math.max(
    0.75,
    Math.min(
      window.devicePixelRatio || 1,
      1.35,
      Math.sqrt(maxCanvasPixels / Math.max(1, width * height)),
    ),
  );
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  requestFrame();
}

function moveCursor(event) {
  if (event.pointerType === "touch") return;
  cursor.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0) translate(-50%, -50%)`;
  cursor.classList.add("is-visible");
}

function addParticle(particle) {
  const budget = reducedMotionQuery.matches ? 500 : 1000;
  if (particles.length >= budget) {
    particles.splice(0, Math.min(particles.length, Math.ceil(budget * 0.08)));
  }

  particles.push({
    age: 0,
    life: particle.life ?? random(0.7, 1.25),
    rotation: random(0, Math.PI * 2),
    spin: random(-1.5, 1.5),
    vx: 0,
    vy: 0,
    gravity: 0,
    ...particle,
  });
}

function addSparkBurst(x, y, count, speed = 105) {
  const edgePadding = Math.min(66, width / 4, height / 4);

  for (let i = 0; i < count; i += 1) {
    const angle = random(0, Math.PI * 2);
    const velocity = random(speed * 0.35, speed);
    let vx = Math.cos(angle) * velocity;
    let vy = Math.sin(angle) * velocity;
    if ((x <= edgePadding && vx < 0) || (x >= width - edgePadding && vx > 0)) vx *= -1;
    if ((y <= edgePadding && vy < 0) || (y >= height - edgePadding && vy > 0)) vy *= -1;

    addParticle({
      type: Math.random() > 0.45 ? "spark" : "dot",
      x,
      y,
      vx,
      vy,
      gravity: 18,
      size: random(2, 6),
      color: randomColor(),
      life: random(0.42, 0.72),
    });
  }
}

function getMaxScreenRadius(x, y) {
  return Math.max(
    Math.hypot(x, y),
    Math.hypot(width - x, y),
    Math.hypot(x, height - y),
    Math.hypot(width - x, height - y),
  );
}

function addScreenRipple(x, y) {
  const reducedMotion = reducedMotionQuery.matches;
  const sides = Math.floor(random(5, 10));
  addParticle({
    type: "screenRipple",
    x,
    y,
    maxRadius: getMaxScreenRadius(x, y) * (reducedMotion ? 0.5 : 1),
    rings: Math.floor(random(reducedMotion ? 2 : 4, reducedMotion ? 4 : 7)),
    spacing: random(22, 38),
    sides,
    polygonPath: createUnitPolygonPath(sides),
    lineWidth: random(1.5, 3),
    color: randomColor(),
    secondaryColor: randomColor(),
    faceted: Math.random() > 0.4,
    dashed: Math.random() > 0.72,
    life: reducedMotion ? 2.2 : random(2.8, 3.5),
  });
}

function addFirework(x, y) {
  const reducedMotion = reducedMotionQuery.matches;
  const edgePadding = Math.min(66, width / 4, height / 4);
  const count = Math.floor(random(reducedMotion ? 18 : 40, reducedMotion ? 30 : 58));

  for (let i = 0; i < count; i += 1) {
    const angle = random(0, Math.PI * 2);
    const speed = random(reducedMotion ? 90 : 180, reducedMotion ? 260 : 620);
    let vx = Math.cos(angle) * speed;
    let vy = Math.sin(angle) * speed;
    if ((x <= edgePadding && vx < 0) || (x >= width - edgePadding && vx > 0)) vx *= -1;
    if ((y <= edgePadding && vy < 0) || (y >= height - edgePadding && vy > 0)) vy *= -1;

    addParticle({
      type: Math.random() > 0.18 ? "comet" : "spark",
      x,
      y,
      vx,
      vy,
      gravity: random(16, 46),
      rotation: Math.atan2(vy, vx),
      spin: random(-0.2, 0.2),
      size: random(2.5, 6),
      color: Math.random() > 0.78 ? "#ffffff" : randomColor(),
      life: reducedMotion ? random(0.9, 1.3) : random(1.15, 2),
    });
  }

  addParticle({
    type: "ring",
    x,
    y,
    size: random(22, 34),
    color: "#ffffff",
    lineWidth: random(2, 4),
    life: 0.65,
  });
}

function addExpandingPattern(x, y, type) {
  const reducedMotion = reducedMotionQuery.matches;
  const arms = Math.floor(random(reducedMotion ? 1 : 2, reducedMotion ? 3 : 5));
  const turns = random(2.5, 4.5);
  const sides = Math.floor(random(5, 11));
  const rays = Math.floor(random(reducedMotion ? 6 : 10, reducedMotion ? 10 : 19));
  const rings = Math.floor(random(reducedMotion ? 2 : 3, reducedMotion ? 4 : 7));
  addParticle({
    type,
    x,
    y,
    maxRadius: getMaxScreenRadius(x, y) * (reducedMotion ? 0.5 : 1),
    color: randomColor(),
    secondaryColor: randomColor(),
    sides,
    arms,
    turns,
    rays,
    rings,
    lineWidth: random(1, 2.8),
    paths: type === "screenSpiral"
      ? createSpiralPaths(arms, turns)
      : createGeometryPaths(sides, rays, rings),
    life: reducedMotion ? 2 : random(2.6, 3.4),
  });
}

function createUnitPolygonPath(sides) {
  const path = new window.Path2D();
  for (let i = 0; i < sides; i += 1) {
    const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function addMotionMotif(x, y) {
  const types = ["spiral", "branch", "geometry", "orbit", "spark"];
  const type = randomItem(types);
  const size = random(7, 18);
  const color = randomColor();

  if (type === "spark") {
    addParticle({
      type,
      x,
      y,
      vx: random(-12, 12),
      vy: random(-12, 12),
      size,
      color,
      life: random(0.32, 0.52),
    });
    return;
  }

  addParticle({
    type,
    x,
    y,
    vx: random(-5, 5),
    vy: random(-5, 5),
    size,
    color,
    sides: Math.floor(random(3, 7)),
    life: random(0.42, 0.68),
  });
}

function drawSpark(size) {
  context.beginPath();
  context.moveTo(0, -size);
  context.quadraticCurveTo(size * 0.18, -size * 0.18, size, 0);
  context.quadraticCurveTo(size * 0.18, size * 0.18, 0, size);
  context.quadraticCurveTo(-size * 0.18, size * 0.18, -size, 0);
  context.quadraticCurveTo(-size * 0.18, -size * 0.18, 0, -size);
  context.fill();
}

function drawPolygon(sides, radius, star = false) {
  const points = star ? sides * 2 : sides;
  context.beginPath();

  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2 - Math.PI / 2;
    const pointRadius = star && i % 2 === 1 ? radius * 0.42 : radius;
    const x = Math.cos(angle) * pointRadius;
    const y = Math.sin(angle) * pointRadius;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }

  context.closePath();
  star ? context.fill() : context.stroke();
}

function createSpiralPaths(arms, turns) {
  const segments = 112;
  const paths = [];

  for (let arm = 0; arm < arms; arm += 1) {
    const path = new window.Path2D();
    for (let i = 0; i <= segments; i += 1) {
      const step = i / segments;
      const angle = step * turns * Math.PI * 2 + (arm / arms) * Math.PI * 2;
      const x = Math.cos(angle) * step;
      const y = Math.sin(angle) * step;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    paths.push(path);
  }

  return paths;
}

function createGeometryPaths(sides, rays, rings) {
  const raysPath = new window.Path2D();
  for (let i = 0; i < rays; i += 1) {
    const angle = (i / rays) * Math.PI * 2;
    raysPath.moveTo(0, 0);
    raysPath.lineTo(Math.cos(angle), Math.sin(angle));
  }

  const polygonsPath = new window.Path2D();
  for (let ring = 1; ring <= rings; ring += 1) {
    const radius = ring / rings;
    for (let i = 0; i < sides; i += 1) {
      const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) polygonsPath.moveTo(x, y);
      else polygonsPath.lineTo(x, y);
    }
    polygonsPath.closePath();
  }

  return [raysPath, polygonsPath];
}

function drawBranch(length, depth) {
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(0, -length);
  context.stroke();

  if (depth === 0) return;

  context.save();
  context.translate(0, -length);
  context.rotate(-0.57);
  context.scale(0.7, 0.7);
  drawBranch(length, depth - 1);
  context.restore();

  context.save();
  context.translate(0, -length);
  context.rotate(0.57);
  context.scale(0.7, 0.7);
  drawBranch(length, depth - 1);
  context.restore();
}

function drawFlower(size) {
  for (let i = 0; i < 6; i += 1) {
    context.save();
    context.rotate((i / 6) * Math.PI * 2);
    context.beginPath();
    context.ellipse(0, -size * 0.48, size * 0.22, size * 0.48, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  context.fillStyle = "#fff1a8";
  context.beginPath();
  context.arc(0, 0, size * 0.18, 0, Math.PI * 2);
  context.fill();
}

function drawScreenRipple(particle, progress) {
  const expansion = particle.maxRadius * progress;
  context.lineWidth = particle.lineWidth * (1 - progress * 0.35);
  context.setLineDash(particle.dashed ? [12, 9] : []);

  for (let i = 0; i < particle.rings; i += 1) {
    const radius = expansion - i * particle.spacing;
    if (radius <= 0) continue;

    context.globalAlpha *= 1 - i * 0.09;
    context.strokeStyle = i % 2 === 0 ? particle.color : particle.secondaryColor;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();

    if (particle.faceted && i % 2 === 0) {
      context.globalAlpha *= 0.62;
      context.strokeStyle = particle.secondaryColor;
      const polygonRadius = radius * 0.985;
      context.save();
      context.scale(polygonRadius, polygonRadius);
      context.lineWidth = particle.lineWidth / polygonRadius;
      context.stroke(particle.polygonPath);
      context.restore();
      context.globalAlpha /= 0.62;
    }

    context.globalAlpha /= 1 - i * 0.09;
  }

  context.setLineDash([]);
}

function drawScreenSpiral(particle, progress) {
  const radius = particle.maxRadius * progress;
  if (radius < 1) return;

  context.save();
  context.scale(radius, radius);
  context.lineWidth = particle.lineWidth / radius;
  for (let arm = 0; arm < particle.paths.length; arm += 1) {
    context.strokeStyle = arm % 2 === 0 ? particle.color : particle.secondaryColor;
    context.stroke(particle.paths[arm]);
  }
  context.restore();
}

function drawScreenGeometry(particle, progress) {
  const radius = particle.maxRadius * progress;
  if (radius < 1) return;

  context.save();
  context.scale(radius, radius);
  context.lineWidth = particle.lineWidth / radius;
  context.strokeStyle = particle.color;
  context.stroke(particle.paths[0]);
  context.strokeStyle = particle.secondaryColor;
  context.stroke(particle.paths[1]);
  context.restore();
}

function drawParticle(particle) {
  const progress = particle.age / particle.life;
  const opacity = Math.max(0, 1 - progress);
  const scale = 1 - progress * 0.35;
  const size = particle.size * scale;

  context.save();
  context.globalAlpha = opacity;
  context.translate(particle.x, particle.y);
  context.rotate(particle.rotation + particle.spin * particle.age);
  context.fillStyle = particle.color;
  context.strokeStyle = particle.color;
  context.lineWidth = Math.max(1, size * 0.13);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.shadowColor = particle.color;
  const glow = particle.type === "spark"
    || particle.type === "dot"
    || particle.type === "flower"
    || particle.type === "emoji"
    || particle.type === "letter"
    || particle.type === "ring";
  context.shadowBlur = glow ? (reducedMotionQuery.matches ? 3 : 5) : 0;

  switch (particle.type) {
    case "spark":
      drawSpark(size);
      break;
    case "dot":
      context.beginPath();
      context.arc(0, 0, size * 0.55, 0, Math.PI * 2);
      context.fill();
      break;
    case "ring":
      context.beginPath();
      context.arc(0, 0, size * (0.7 + progress * 1.5), 0, Math.PI * 2);
      context.lineWidth = particle.lineWidth ?? context.lineWidth;
      context.stroke();
      break;
    case "ripple": {
      const radius = size * (0.35 + progress * 0.9);
      context.lineWidth = Math.max(1, size * 0.08);
      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha *= 0.7;
      drawPolygon(particle.sides, radius * 0.72);
      break;
    }
    case "screenRipple":
      drawScreenRipple(particle, progress);
      break;
    case "screenSpiral":
      drawScreenSpiral(particle, progress);
      break;
    case "screenGeometry":
      drawScreenGeometry(particle, progress);
      break;
    case "comet":
      context.beginPath();
      context.moveTo(-size * 4, 0);
      context.lineTo(size * 0.6, 0);
      context.stroke();
      context.beginPath();
      context.arc(0, 0, size * 0.5, 0, Math.PI * 2);
      context.fill();
      break;
    case "spiral": {
      context.beginPath();
      for (let i = 0; i <= 42; i += 1) {
        const t = (i / 42) * Math.PI * 4;
        const radius = (i / 42) * size;
        const x = Math.cos(t) * radius;
        const y = Math.sin(t) * radius;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
      break;
    }
    case "branch":
      drawBranch(size, 3);
      break;
    case "geometry":
      drawPolygon(particle.sides, size, true);
      break;
    case "orbit":
      context.beginPath();
      context.ellipse(0, 0, size, size * 0.45, 0, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(size * 0.72, 0, size * 0.13, 0, Math.PI * 2);
      context.fill();
      break;
    case "flower":
      drawFlower(size);
      break;
    case "emoji":
      context.font = `${size * 1.7}px system-ui, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(particle.glyph, 0, 0);
      break;
    case "letter":
      context.font = `700 ${size * 1.9}px Georgia, serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(particle.glyph, 0, 0);
      break;
    default:
      break;
  }

  context.restore();
}

function renderFrame(time) {
  animationFrame = 0;
  const delta = previousFrameTime
    ? Math.min((time - previousFrameTime) / 1000, 0.033)
    : 1 / 60;
  previousFrameTime = time;

  context.clearRect(0, 0, width, height);
  drawHoldEffect(delta);

  let activeParticles = 0;
  for (let i = 0; i < particles.length; i += 1) {
    const particle = particles[i];
    particle.age += delta;
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
    const drag = 0.985 ** (delta * 60);
    particle.vx *= drag;
    particle.vy = particle.vy * drag + particle.gravity * delta;

    if (particle.age >= particle.life) {
      continue;
    }

    particles[activeParticles] = particle;
    activeParticles += 1;
    drawParticle(particle);
  }
  particles.length = activeParticles;

  if (particles.length > 0 || (holdEffect && (!reducedMotionQuery.matches || holdEffect.releasing))) {
    requestFrame();
  } else if (!holdEffect) {
    context.clearRect(0, 0, width, height);
    previousFrameTime = 0;
  } else {
    previousFrameTime = 0;
  }
}

function requestFrame() {
  if (!animationFrame) {
    animationFrame = window.requestAnimationFrame(renderFrame);
  }
}

function handlePointerMove(event) {
  moveCursor(event);
  const coalescedEvents = event.getCoalescedEvents?.();
  const pointerEvents = coalescedEvents?.length ? coalescedEvents : [event];
  let addedTrail = false;

  for (const pointerEvent of pointerEvents) {
    const current = { x: pointerEvent.clientX, y: pointerEvent.clientY };
    if (!previousPointer) {
      previousPointer = current;
      continue;
    }

    const dx = current.x - previousPointer.x;
    const dy = current.y - previousPointer.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 3) {
      previousPointer = current;
      continue;
    }

    const stepSize = reducedMotionQuery.matches ? 34 : 22;
    const steps = Math.min(Math.ceil(distance / stepSize), 24);
    for (let i = 1; i <= steps; i += 1) {
      const progress = i / steps;
      addMotionMotif(
        previousPointer.x + dx * progress,
        previousPointer.y + dy * progress,
      );
    }

    previousPointer = current;
    addedTrail ||= steps > 0;
  }

  if (addedTrail) requestFrame();
}

function getMappedSample(x, y) {
  const lane = Math.min(4, Math.max(0, Math.floor((y / height) * 5)));
  const zone = Math.min(4, Math.max(0, Math.floor((x / width) * 5)));

  if (lane < 3) {
    const instrument = ["violin", "piano", "flute"][lane];
    const target = noteZones[zone];
    const anchor = instrumentAnchors.reduce((nearest, current) => (
      Math.abs(current.midi - target.midi) < Math.abs(nearest.midi - target.midi)
        ? current
        : nearest
    ));
    return {
      path: `assets/audio/instruments/${instrument}/${anchor.note}.mp3`,
      playbackRate: 2 ** ((target.midi - anchor.midi) / 12),
      lane,
    };
  }

  const samples = lane === 3 ? natureSamples : percussionSamples;
  const sampleIndex = Math.min(samples.length - 1, Math.floor((zone / 5) * samples.length));
  return { path: samples[sampleIndex], playbackRate: 1, lane };
}

function getAudioContext() {
  if (typeof window.AudioContext !== "function") {
    if (!audioSupportWarningShown) {
      console.warn("Sampled audio requires Web Audio support in this browser.");
      audioSupportWarningShown = true;
    }
    return null;
  }
  if (!audioContext) {
    const newContext = new window.AudioContext();
    const newMasterGain = newContext.createGain();
    newMasterGain.gain.value = soundEnabled ? 0.8 : 0;
    newMasterGain.connect(newContext.destination);
    audioContext = newContext;
    audioMasterGain = newMasterGain;
  }
  return audioContext;
}

function loadSample(path) {
  if (sampleBuffers.has(path)) return Promise.resolve(sampleBuffers.get(path));
  if (sampleLoads.has(path)) return sampleLoads.get(path);

  const loading = fetch(path)
    .then((response) => {
      if (!response.ok) throw new Error(`Could not load sample ${path}: HTTP ${response.status}`);
      return response.arrayBuffer();
    })
    .then((data) => audioContext.decodeAudioData(data))
    .then((buffer) => {
      sampleBuffers.set(path, buffer);
      return buffer;
    })
    .catch((error) => {
      sampleLoads.delete(path);
      throw error;
    });
  sampleLoads.set(path, loading);
  return loading;
}

async function playMappedSound(x, y) {
  if (!soundEnabled) return;

  try {
    const activeAudioContext = getAudioContext();
    if (!activeAudioContext) return;
    if (activeAudioContext.state === "suspended") await activeAudioContext.resume();
    const sample = getMappedSample(x, y);
    const buffer = await loadSample(sample.path);
    if (!soundEnabled) return;

    const start = activeAudioContext.currentTime;
    const source = activeAudioContext.createBufferSource();
    const volume = activeAudioContext.createGain();
    const durationLimit = sample.lane < 3 ? 1.25 : 0.75;
    const duration = Math.min(buffer.duration / sample.playbackRate, durationLimit);
    const end = start + duration;

    source.buffer = buffer;
    source.playbackRate.setValueAtTime(sample.playbackRate, start);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.linearRampToValueAtTime(sample.lane < 3 ? 0.19 : 0.16, start + 0.012);
    volume.gain.setValueAtTime(sample.lane < 3 ? 0.19 : 0.16, Math.max(start + 0.02, end - 0.08));
    volume.gain.exponentialRampToValueAtTime(0.0001, end);
    source.connect(volume);
    volume.connect(audioMasterGain);
    source.start(start);
    source.stop(end + 0.02);
  } catch (error) {
    console.warn("The mapped sound could not be played.", error);
  }
}

function createHoldEffect(x, y) {
  const mode = randomItem(["resonance", "aurora", "constellation"]);
  const points = mode === "constellation"
    ? Array.from({ length: reducedMotionQuery.matches ? 24 : 42 }, () => ({
      x: random(0, width),
      y: random(0, height),
      phase: random(0, Math.PI * 2),
    }))
    : [];
  const connections = [];

  if (mode === "constellation") {
    for (let i = 0; i < points.length; i += 1) {
      const nearest = points
        .map((point, index) => ({
          index,
          distance: Math.hypot(points[i].x - point.x, points[i].y - point.y),
        }))
        .filter((point) => point.index !== i && point.distance < Math.min(width, height) * 0.2)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 2);

      for (const point of nearest) {
        if (point.index > i) connections.push([i, point.index]);
      }
    }
  }

  return {
    mode,
    x,
    y,
    color: randomColor(),
    secondaryColor: randomColor(),
    points,
    connections,
    elapsed: 0,
    releasing: false,
    fadeRemaining: holdFadeDuration,
  };
}

function drawHoldEffect(delta) {
  if (!holdEffect) return;
  const effect = holdEffect;
  effect.elapsed += delta;
  if (effect.releasing) {
    effect.fadeRemaining -= delta;
    if (effect.fadeRemaining <= 0) {
      holdEffect = null;
      return;
    }
  }

  const fade = effect.releasing ? effect.fadeRemaining / holdFadeDuration : 1;
  const phase = reducedMotionQuery.matches ? 0 : effect.elapsed;
  context.save();
  context.globalAlpha = 0.22 * fade;

  if (effect.mode === "resonance") {
    const maxRadius = getMaxScreenRadius(effect.x, effect.y);
    context.lineWidth = reducedMotionQuery.matches ? 1 : 1.5;
    for (let ring = 0; ring < 6; ring += 1) {
      const progress = reducedMotionQuery.matches
        ? (ring + 1) / 7
        : ((phase * 0.18 + ring / 6) % 1);
      context.globalAlpha = (0.18 - ring * 0.018) * fade;
      context.strokeStyle = ring % 2 === 0 ? effect.color : effect.secondaryColor;
      context.beginPath();
      context.arc(effect.x, effect.y, maxRadius * progress, 0, Math.PI * 2);
      context.stroke();
    }
  } else if (effect.mode === "aurora") {
    context.lineWidth = Math.max(34, height * 0.12);
    context.lineCap = "round";
    for (let band = 0; band < 4; band += 1) {
      const offset = reducedMotionQuery.matches ? 0 : Math.sin(phase * 0.32 + band * 1.7) * height * 0.06;
      const baseline = height * (0.22 + band * 0.19) + offset;
      context.globalAlpha = (0.05 + (band % 2) * 0.012) * fade;
      context.strokeStyle = band % 2 === 0 ? effect.color : effect.secondaryColor;
      context.beginPath();
      context.moveTo(-width * 0.05, baseline);
      context.bezierCurveTo(
        width * 0.24,
        baseline - height * (0.18 + Math.sin(phase * 0.2 + band) * 0.05),
        width * 0.68,
        baseline + height * (0.14 + Math.cos(phase * 0.23 + band) * 0.05),
        width * 1.05,
        baseline - height * 0.04,
      );
      context.stroke();
    }
  } else {
    context.lineWidth = 1;
    context.strokeStyle = effect.secondaryColor;
    context.globalAlpha = 0.13 * fade;
    for (const [fromIndex, toIndex] of effect.connections) {
      const from = effect.points[fromIndex];
      const to = effect.points[toIndex];
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    }

    for (const point of effect.points) {
      const twinkle = reducedMotionQuery.matches
        ? 0.65
        : 0.5 + Math.sin(phase * 1.4 + point.phase) * 0.3;
      context.globalAlpha = twinkle * 0.52 * fade;
      context.fillStyle = effect.color;
      context.beginPath();
      context.arc(point.x, point.y, 1.2 + twinkle * 1.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.restore();
}

function addClickBurst(x, y) {
  const burstType = Math.floor(Math.random() * 8);

  if (burstType < 2) {
    addScreenRipple(x, y);
  } else if (burstType < 4) {
    addFirework(x, y);
  } else if (burstType === 4) {
    addExpandingPattern(x, y, "screenSpiral");
  } else if (burstType === 5) {
    addExpandingPattern(x, y, "screenGeometry");
  } else if (burstType === 6) {
    addParticle({ type: "flower", x, y, size: random(34, 52), color: randomColor(), life: 1.2 });
    addParticle({ type: "ring", x, y, size: random(30, 48), color: randomColor(), life: 0.9 });
    addSparkBurst(x, y, 24, 150);
  } else {
    const variant = Math.floor(Math.random() * 3);
    if (variant === 0) {
      addParticle({
        type: "emoji",
        x,
        y,
        size: random(42, 64),
        color: randomColor(),
        glyph: randomItem(emoji),
        vy: -18,
        life: 1.25,
      });
    } else if (variant === 1) {
      addParticle({ type: "emoji", x, y, size: random(46, 68), color: randomColor(), glyph: "🦄", life: 1.3 });
    } else {
      const glyph = String.fromCharCode(Math.floor(random(65, 91)));
      addParticle({ type: "letter", x, y, size: random(44, 66), color: randomColor(), glyph, vy: -14, life: 1.25 });
    }
    addSparkBurst(x, y, 22, 140);
  }

  requestFrame();
}

canvas.addEventListener("pointermove", handlePointerMove, { passive: true });
canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || pointerPress) return;
  moveCursor(event);
  cursor.classList.add("is-down");
  previousPointer = { x: event.clientX, y: event.clientY };
  const press = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    held: false,
    timer: 0,
  };
  pointerPress = press;
  if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
  press.timer = window.setTimeout(() => {
    if (pointerPress !== press) return;
    press.held = true;
    holdEffect = createHoldEffect(press.x, press.y);
    cursor.classList.add("is-holding");
    requestFrame();
  }, holdThreshold);
});
canvas.addEventListener("pointerleave", () => {
  previousPointer = null;
  cursor.classList.remove("is-visible");
});
function finishPointerPress(event, canceled = false) {
  if (!pointerPress || (event && event.pointerId !== pointerPress.pointerId)) return;
  const press = pointerPress;
  pointerPress = null;
  window.clearTimeout(press.timer);
  cursor.classList.remove("is-down", "is-holding");

  if (press.held) {
    if (holdEffect) {
      holdEffect.releasing = true;
      holdEffect.fadeRemaining = holdFadeDuration;
      requestFrame();
    }
  } else if (!canceled) {
    const x = event?.clientX ?? press.x;
    const y = event?.clientY ?? press.y;
    addClickBurst(x, y);
    void playMappedSound(x, y);
  }
}

window.addEventListener("pointerup", (event) => finishPointerPress(event));
window.addEventListener("pointercancel", (event) => finishPointerPress(event, true));
window.addEventListener("resize", resizeCanvas, { passive: true });
window.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() === "m" && !event.repeat) {
    soundEnabled = !soundEnabled;
    if (audioMasterGain && audioContext) {
      audioMasterGain.gain.setTargetAtTime(soundEnabled ? 0.8 : 0, audioContext.currentTime, 0.025);
    }
  }
});

resizeCanvas();
