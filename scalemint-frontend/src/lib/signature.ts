// Renders a typed name as a cursive signature with a date line underneath, producing a single
// PNG that can be dragged onto a document and burned in as one unit (signature + date together).
export async function generateSignatureImage(name: string): Promise<string> {
  await document.fonts.load("600 56px Caveat");
  await document.fonts.ready;

  const canvas = document.createElement('canvas');
  canvas.width = 520;
  canvas.height = 170;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2937';
  ctx.font = "600 56px 'Caveat', cursive";
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(name, 16, 95);

  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16, 112);
  ctx.lineTo(500, 112);
  ctx.stroke();

  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#6b7280';
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  ctx.fillText(`Signed on ${dateStr}`, 16, 140);

  return canvas.toDataURL('image/png');
}

export interface SignaturePlacement {
  pageNumber: number;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  signatureImageBase64: string;
}
