// The rotate prompt, drawn in CSS px over the whole canvas while a touch device is in portrait.
/** Title and body font sizes in CSS px for a window `width` CSS px wide; the body is at least 14 CSS px. */
export function rotatePromptFonts(width: number): { title: number; body: number } {
  const title = Math.max(22, Math.round(width / 14));
  return { title, body: Math.max(14, Math.round(title * 0.55)) };
}

/** Shown instead of the scene while a touch device is in portrait; the run doesn't step meanwhile. */
export function drawRotatePrompt(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);
  const dpr = window.devicePixelRatio || 1;
  const fonts = rotatePromptFonts(width / dpr);
  const size = fonts.title * dpr;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Rotate your device', width / 2, height / 2);
  ctx.font = `400 ${fonts.body * dpr}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('The game plays in landscape', width / 2, height / 2 + size * 1.2);
  ctx.restore();
}
