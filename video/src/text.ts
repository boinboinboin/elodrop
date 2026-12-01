// Text width in the video's font (Redaction, loaded by Race's useFont before any frame renders)
let canvas: HTMLCanvasElement | null = null;
export function textWidth(text: string, size: number, weight: number) {
  canvas ??= document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `${weight} ${size}px Redaction`;
  return ctx.measureText(text).width;
}

// A font size at most `size` that fits `text` on one line in `room` pixels (to 94%: the page lays text out a little
// wider than the canvas measures it)
export const fitSize = (text: string, size: number, weight: number, room: number) => Math.min(size, (size * room * 0.94) / textWidth(text, size, weight));
