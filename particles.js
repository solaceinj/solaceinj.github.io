(() => {
  "use strict";

  const canvas = document.getElementById("particle-field");
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const points = Array.from({ length: 96 }, (_, idx) => {
    const angle = idx * 2.399963229728653;
    const radius = Math.sqrt((idx + 0.5) / 96);
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, endX: ((idx * 73 + 19) % 101) / 100, endY: ((idx * 47 + 11) % 103) / 102, radius: idx % 9 === 0 ? 2 : 1.15 };
  });
  let width = innerWidth;
  let height = innerHeight;
  let frame = 0;

  function draw() {
    frame = 0;
    if (document.hidden) return;
    const progress = reduce.matches ? 1 : Math.min(1, Math.max(0, scrollY / (height * 1.65)));
    const spread = progress * progress * (3 - 2 * progress);
    const radius = Math.min(width * 0.32, 235);
    const centerX = width * 0.5;
    const centerY = Math.min(height * 0.42, 365);
    ctx.clearRect(0, 0, width, height);
    const positions = points.map((point) => ({ x: centerX + point.x * radius * (1 - spread) + (point.endX * width - centerX) * spread, y: centerY + point.y * radius * 0.7 * (1 - spread) + (point.endY * height - centerY) * spread }));
    for (let idx = 0; idx < positions.length; idx++) {
      const point = positions[idx];
      if (spread < 0.98) {
        for (let next = idx + 1; next < Math.min(idx + 18, positions.length); next++) {
          const distance = Math.hypot(point.x - positions[next].x, point.y - positions[next].y);
          if (distance > 69) continue;
          ctx.strokeStyle = `rgba(153,193,241,${(1 - distance / 69) * (1 - spread) * 0.2})`;
          ctx.beginPath();
          ctx.moveTo(point.x, point.y);
          ctx.lineTo(positions[next].x, positions[next].y);
          ctx.stroke();
        }
      }
      ctx.beginPath();
      ctx.fillStyle = `rgba(173,208,250,${0.24 + (idx % 5) * 0.07})`;
      ctx.arc(point.x, point.y, points[idx].radius, 0, Math.PI * 2);
      ctx.fill();
    }
    canvas.dataset.spread = spread.toFixed(3);
  }

  function requestDraw() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    requestDraw();
  }

  addEventListener("scroll", requestDraw, { passive: true });
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else requestDraw();
  });
  reduce.addEventListener("change", requestDraw);
  resize();
})();
