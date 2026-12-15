import { useEffect, useRef, useState, type DragEvent } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { generateSignatureImage, type SignaturePlacement } from '../lib/signature';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const STAMP_WIDTH_PERCENT = 0.28;
const STAMP_ASPECT = 170 / 520; // generated signature canvas is 520x170

interface Placement {
  pageNumber: number;
  xPercent: number;
  yPercent: number;
}

interface ContractSigningPadProps {
  fileBlob: Blob;
  fileName: string;
  signedByName: string;
  confirming: boolean;
  onConfirm: (placements: SignaturePlacement[]) => void;
}

export function ContractSigningPad({ fileBlob, fileName, signedByName, confirming, onConfirm }: ContractSigningPadProps) {
  const isPdf = /\.pdf$/i.test(fileName);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [pageCanvases, setPageCanvases] = useState<HTMLCanvasElement[]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    generateSignatureImage(signedByName || ' ').then((url) => {
      if (!cancelled) setSignatureDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [signedByName]);

  useEffect(() => {
    if (!isPdf) {
      const url = URL.createObjectURL(fileBlob);
      setImageUrl(url);
      return () => URL.revokeObjectURL(url);
    }

    let cancelled = false;
    (async () => {
      const arrayBuffer = await fileBlob.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const canvases: HTMLCanvasElement[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.4 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        canvas.style.display = 'block';
        const ctx = canvas.getContext('2d')!;
        // pdf.js paces rendering with requestAnimationFrame, which browsers suspend while a tab
        // is backgrounded/hidden - fall back to a timer so signing still completes in that case.
        await renderPageResilient(page, canvas, ctx, viewport);
        canvases.push(canvas);
      }
      if (!cancelled) setPageCanvases(canvases);
    })();
    return () => {
      cancelled = true;
    };
  }, [fileBlob, isPdf]);

  function handleDrop(pageNumber: number, e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const stampWidthPx = rect.width * STAMP_WIDTH_PERCENT;
    const stampHeightPx = stampWidthPx * STAMP_ASPECT;
    const maxX = 1 - STAMP_WIDTH_PERCENT;
    const maxY = 1 - (stampHeightPx / rect.height);
    const xPercent = clamp(((e.clientX - rect.left) - stampWidthPx / 2) / rect.width, 0, maxX);
    const yPercent = clamp(((e.clientY - rect.top) - stampHeightPx / 2) / rect.height, 0, maxY);
    setPlacement({ pageNumber, xPercent, yPercent });
  }

  function handleConfirm() {
    if (!placement || !signatureDataUrl) return;
    onConfirm([
      {
        pageNumber: placement.pageNumber,
        xPercent: placement.xPercent,
        yPercent: placement.yPercent,
        widthPercent: STAMP_WIDTH_PERCENT,
        signatureImageBase64: signatureDataUrl,
      },
    ]);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Drag your signature onto the document, then confirm.</p>

      {signatureDataUrl && (
        <img
          src={signatureDataUrl}
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/plain', 'signature-stamp')}
          alt="Your signature"
          className="w-48 cursor-grab rounded-md border border-dashed border-gray-300 bg-white p-1"
        />
      )}

      <div className="max-h-[480px] space-y-3 overflow-y-auto rounded-md border border-gray-200 bg-gray-50 p-3">
        {isPdf
          ? pageCanvases.map((canvas, index) => (
              <PageDropTarget
                key={index}
                pageNumber={index}
                canvas={canvas}
                placement={placement?.pageNumber === index ? placement : null}
                signatureDataUrl={signatureDataUrl}
                onDrop={handleDrop}
                onClear={() => setPlacement(null)}
              />
            ))
          : imageUrl && (
              <ImageDropTarget
                imageUrl={imageUrl}
                placement={placement?.pageNumber === 0 ? placement : null}
                signatureDataUrl={signatureDataUrl}
                onDrop={handleDrop}
                onClear={() => setPlacement(null)}
              />
            )}
      </div>

      <button
        type="button"
        onClick={handleConfirm}
        disabled={!placement || confirming}
        className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
      >
        {confirming ? 'Signing...' : 'Confirm & Sign'}
      </button>
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

async function renderPageResilient(
  page: pdfjsLib.PDFPageProxy,
  canvas: HTMLCanvasElement,
  canvasContext: CanvasRenderingContext2D,
  viewport: ReturnType<pdfjsLib.PDFPageProxy['getViewport']>
) {
  if (!document.hidden) {
    await page.render({ canvas, canvasContext, viewport }).promise;
    return;
  }
  const originalRaf = window.requestAnimationFrame;
  window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 0);
  try {
    await page.render({ canvas, canvasContext, viewport }).promise;
  } finally {
    window.requestAnimationFrame = originalRaf;
  }
}

function PageDropTarget({
  pageNumber,
  canvas,
  placement,
  signatureDataUrl,
  onDrop,
  onClear,
}: {
  pageNumber: number;
  canvas: HTMLCanvasElement;
  placement: Placement | null;
  signatureDataUrl: string | null;
  onDrop: (pageNumber: number, e: DragEvent<HTMLDivElement>) => void;
  onClear: () => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (wrapper) {
      wrapper.innerHTML = '';
      wrapper.appendChild(canvas);
    }
  }, [canvas]);

  return (
    <div
      className="relative mx-auto bg-white shadow-sm"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => onDrop(pageNumber, e)}
    >
      <div ref={wrapperRef} />
      {placement && signatureDataUrl && (
        <PlacedStamp placement={placement} signatureDataUrl={signatureDataUrl} onClear={onClear} />
      )}
    </div>
  );
}

function ImageDropTarget({
  imageUrl,
  placement,
  signatureDataUrl,
  onDrop,
  onClear,
}: {
  imageUrl: string;
  placement: Placement | null;
  signatureDataUrl: string | null;
  onDrop: (pageNumber: number, e: DragEvent<HTMLDivElement>) => void;
  onClear: () => void;
}) {
  return (
    <div
      className="relative mx-auto bg-white shadow-sm"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => onDrop(0, e)}
    >
      <img src={imageUrl} alt="Document to sign" className="block w-full" />
      {placement && signatureDataUrl && (
        <PlacedStamp placement={placement} signatureDataUrl={signatureDataUrl} onClear={onClear} />
      )}
    </div>
  );
}

function PlacedStamp({
  placement,
  signatureDataUrl,
  onClear,
}: {
  placement: Placement;
  signatureDataUrl: string;
  onClear: () => void;
}) {
  return (
    <div
      className="group absolute"
      style={{ left: `${placement.xPercent * 100}%`, top: `${placement.yPercent * 100}%`, width: `${STAMP_WIDTH_PERCENT * 100}%` }}
    >
      <img src={signatureDataUrl} alt="Placed signature" className="w-full" />
      <button
        type="button"
        onClick={onClear}
        aria-label="Remove placed signature"
        className="absolute -right-2 -top-2 hidden h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white group-hover:flex"
      >
        ×
      </button>
    </div>
  );
}
