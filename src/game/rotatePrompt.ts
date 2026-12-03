// The rotate prompt, drawn in canvas px over the whole canvas while a touch device is in portrait.
/**
 * Title and body font sizes in canvas px for a canvas `width` canvas px wide. Outside the Mobile view (tablets)
 * these are the sizes the prompt always had; in the Mobile view the body is at least 14 CSS px.
 */
export function rotatePromptFonts(width: number, dpr: number, mobileView: boolean): { title: number; body: number } {
  if (!mobileView) {
    const title = Math.max(16, Math.round(width / 14));
    return { title, body: Math.round(title * 0.55) };
  }
  const title = Math.max(22, Math.round(width / dpr / 14));
  return { title: title * dpr, body: Math.max(14, Math.round(title * 0.55)) * dpr };
}

/** Shown instead of the scene while a touch device is in portrait; the run doesn't step meanwhile. */
export function drawRotatePrompt(ctx: CanvasRenderingContext2D, mobileView: boolean): void {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);
  const fonts = rotatePromptFonts(width, window.devicePixelRatio || 1, mobileView);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${fonts.title}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Rotate your device', width / 2, height / 2);
  ctx.font = `400 ${fonts.body}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('The game plays in landscape', width / 2, height / 2 + fonts.title * 1.2);
  ctx.restore();
}
