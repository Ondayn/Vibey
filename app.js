const canvas = document.querySelector("#playground");
const cursor = document.querySelector("#cursor");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("This browser does not support the canvas needed for the playground.");
}

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const palette = [184, 205, 258, 284, 326, 42, 151];
const emoji = ["✨", "💖", "🌙", "🦋", "🌸", "⭐", "🫧"];
const noteFrequencies = [523.25, 587.33, 659.25, 783.99, 880];
const particles = [];

let width = 0;
let height = 0;
let pixelRatio = 1;
let animationFrame = 0;
let previousFrameTime = 0;
let previousPointer = null;
let audioContext = null;
let soundEnabled = true;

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
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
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
  const budget = reducedMotionQuery.matches ? 700 : 1500;
  if (particles.length >= budget) {
    particles.splice(0, particles.length - budget + 1);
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
  context.shadowBlur = reducedMotionQuery.matches ? 4 : 9;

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

  context.save();
  context.globalCompositeOperation = "destination-out";
  context.fillStyle = `rgba(0, 0, 0, ${reducedMotionQuery.matches ? 0.22 : 0.12})`;
  context.fillRect(0, 0, width, height);
  context.restore();

  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.age += delta;
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
    const drag = 0.985 ** (delta * 60);
    particle.vx *= drag;
    particle.vy = particle.vy * drag + particle.gravity * delta;

    if (particle.age >= particle.life) {
      particles.splice(i, 1);
    } else {
      drawParticle(particle);
    }
  }

  if (particles.length > 0) {
    requestFrame();
  } else {
    context.clearRect(0, 0, width, height);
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

function playClickSound() {
  if (!soundEnabled || typeof window.AudioContext !== "function") return;
  if (!audioContext) audioContext = new window.AudioContext();
  if (audioContext.state === "suspended") {
    void audioContext.resume().catch((error) => {
      console.warn("The click sound could not be started.", error);
    });
  }

  const start = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const volume = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = randomItem(noteFrequencies) * random(0.97, 1.03);
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(0.045, start + 0.018);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
  oscillator.connect(volume);
  volume.connect(audioContext.destination);
  oscillator.start(start);
  oscillator.stop(start + 0.2);
}

function addClickBurst(x, y) {
  const edgePadding = Math.min(66, width / 4, height / 4);
  x = Math.max(edgePadding, Math.min(width - edgePadding, x));
  y = Math.max(edgePadding, Math.min(height - edgePadding, y));
  const count = reducedMotionQuery.matches ? 8 : 14;
  const burstType = Math.floor(Math.random() * 7);

  if (burstType === 0) {
    addSparkBurst(x, y, count, 95);
  } else if (burstType === 1) {
    addParticle({
      type: "ripple",
      x,
      y,
      size: random(28, 38),
      sides: Math.floor(random(3, 7)),
      color: randomColor(),
      life: 0.62,
    });
    addSparkBurst(x, y, Math.ceil(count * 0.5), 65);
  } else if (burstType === 2) {
    addParticle({ type: "ring", x, y, size: random(16, 24), color: randomColor(), life: 0.55 });
    addSparkBurst(x, y, count + 4, 125);
  } else if (burstType === 3) {
    addParticle({
      type: "emoji",
      x,
      y,
      size: random(25, 38),
      color: randomColor(),
      glyph: randomItem(emoji),
      vy: -14,
      life: 0.82,
    });
    addSparkBurst(x, y, Math.ceil(count * 0.5), 75);
  } else if (burstType === 4) {
    addParticle({ type: "flower", x, y, size: random(22, 32), color: randomColor(), life: 0.85 });
    addSparkBurst(x, y, Math.ceil(count * 0.5), 70);
  } else if (burstType === 5) {
    addParticle({ type: "emoji", x, y, size: random(30, 42), color: randomColor(), glyph: "🦄", life: 0.86 });
    addSparkBurst(x, y, Math.ceil(count * 0.6), 75);
  } else {
    const glyph = String.fromCharCode(Math.floor(random(65, 91)));
    addParticle({ type: "letter", x, y, size: random(25, 38), color: randomColor(), glyph, vy: -12, life: 0.82 });
    addSparkBurst(x, y, Math.ceil(count * 0.5), 70);
  }

  playClickSound();
  requestFrame();
}

canvas.addEventListener("pointermove", handlePointerMove, { passive: true });
canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  moveCursor(event);
  cursor.classList.add("is-down");
  previousPointer = { x: event.clientX, y: event.clientY };
  addClickBurst(event.clientX, event.clientY);
});
canvas.addEventListener("pointerleave", () => {
  previousPointer = null;
  cursor.classList.remove("is-visible", "is-down");
});
window.addEventListener("pointerup", () => cursor.classList.remove("is-down"));
window.addEventListener("pointercancel", () => cursor.classList.remove("is-down"));
window.addEventListener("resize", resizeCanvas, { passive: true });
window.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() === "m" && !event.repeat) {
    soundEnabled = !soundEnabled;
  }
});

resizeCanvas();
