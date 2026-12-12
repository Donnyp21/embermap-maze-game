// Particles: drifting ember motes in the lantern light, sparkle bursts for
// pickups, stone shards when a warden catches you, and the gate's fanfare
// of light when it finally opens. All procedural, no image assets.

export function makeParticleField() {
  return { sparks: [], motes: [] };
}

function pushSpark(field, spark) {
  if (field.sparks.length < 420) field.sparks.push(spark);
}

/** A burst of glowing sparks at a pixel position. */
export function burst(field, x, y, { count = 18, colour = "#ffb84d", speed = 130, life = 0.7, size = 3, gravity = -30 } = {}) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    pushSpark(field, {
      x, y,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      age: 0, life: life * (0.6 + Math.random() * 0.8),
      size: size * (0.6 + Math.random() * 0.9),
      colour, gravity,
    });
  }
}

/** Grey stone shards for a warden catch. */
export function stoneShards(field, x, y) {
  burst(field, x, y, { count: 22, colour: "#9fb4b8", speed: 170, life: 0.55, size: 4, gravity: 260 });
}

/** The gate opening: a tall fountain of amber and teal light. */
export function gateFanfare(field, x, y) {
  for (let i = 0; i < 90; i++) {
    pushSpark(field, {
      x: x + (Math.random() - 0.5) * 44, y,
      vx: (Math.random() - 0.5) * 90, vy: -(120 + Math.random() * 240),
      age: 0, life: 1 + Math.random() * 1.1,
      size: 2 + Math.random() * 3.4,
      colour: ["#ffd27a", "#ffb84d", "#7fe7d2", "#fff3d6"][i % 4],
      gravity: 60,
    });
  }
}

/** Seed the slow ambient motes that drift through the whole scene. */
export function seedMotes(field, width, height, count = 70) {
  field.motes = [];
  for (let i = 0; i < count; i++) {
    field.motes.push({
      x: Math.random() * width, y: Math.random() * height,
      drift: 4 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      size: 1 + Math.random() * 2.2,
    });
  }
}

export function updateParticles(field, dt, time, width, height) {
  for (const s of field.sparks) {
    s.age += dt;
    s.vy += s.gravity * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 1 - 1.6 * dt;
  }
  field.sparks = field.sparks.filter((s) => s.age < s.life);
  for (const m of field.motes) {
    m.y -= m.drift * dt;
    m.x += Math.sin(time * 0.7 + m.phase) * 6 * dt;
    if (m.y < -6) { m.y = height + 6; m.x = Math.random() * width; }
  }
}

export function drawParticles(ctx, field, time) {
  ctx.save();
  for (const m of field.motes) {
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.7 + m.phase));
    ctx.globalAlpha = twinkle * 0.5;
    ctx.fillStyle = "#ffcf87";
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of field.sparks) {
    const fade = 1 - s.age / s.life;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = s.colour;
    ctx.shadowColor = s.colour;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
