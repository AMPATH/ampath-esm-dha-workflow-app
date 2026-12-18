import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

export interface PdfLayoutOptions {
  /** Left-hand footer text on every page. */
  footerText?: string;
  /** Page margin in mm. */
  marginMm?: number;
}

const BLOCK_SELECTOR = '[data-pdf-block]';
const REPEAT_SELECTOR = '[data-pdf-repeat]';
const SCALE = 2;
// 0.8 keeps text crisp at print resolution; higher mostly adds file size.
const JPEG_QUALITY = 0.8;
const FOOTER_MM = 8;
const GAP_MM = 2;

/** A vertical band of the captured image, in canvas pixels. */
export interface Region {
  top: number;
  height: number;
}

/** Part of a region placed on a page: `sourceTop`/`height` in the capture, `y` on the page (px). */
export interface PageSlice {
  sourceTop: number;
  height: number;
  y: number;
}

/**
 * Lays regions out on pages, all sizes in the same pixel unit. A region goes on the current page
 * when it fits; otherwise it starts a new page, and only a region taller than a whole page is
 * split. `firstTop` / `laterTop` is where content starts (later pages leave room for the
 * repeated strip); `pageBottom` is where it must end.
 */
export function planPages(
  regions: Array<Region>,
  { firstTop, laterTop, pageBottom }: { firstTop: number; laterTop: number; pageBottom: number },
): Array<Array<PageSlice>> {
  const pages: Array<Array<PageSlice>> = [[]];
  let y = firstTop;
  let top = firstTop;
  const newPage = () => {
    pages.push([]);
    y = laterTop;
    top = laterTop;
  };

  for (const region of regions) {
    if (region.height <= 0) continue;
    if (y + region.height > pageBottom && y > top) newPage();
    let offset = 0;
    while (offset < region.height) {
      const height = Math.min(region.height - offset, pageBottom - y);
      pages[pages.length - 1].push({ sourceTop: region.top + offset, height, y });
      offset += height;
      y += height;
      if (offset < region.height) newPage();
    }
  }
  return pages.filter((page) => page.length);
}

/**
 * Renders an element as an A4 portrait PDF.
 *
 * The element is captured once. Children marked `data-pdf-block` are kept whole on a page and
 * only split when a single block is taller than a page. An element marked `data-pdf-repeat`
 * (e.g. a patient name strip) is left out of page 1 and drawn at the top of every later page.
 * Pages get a footer with `footerText` (default: the element's `data-pdf-footer`) and
 * "Page x of y". Without blocks the whole element is one block.
 */
export async function renderElementToPdf(
  element: HTMLElement,
  { footerText = element.dataset.pdfFooter ?? '', marginMm = 10 }: PdfLayoutOptions = {},
): Promise<jsPDF> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidthMm = pageWidth - marginMm * 2;

  const repeatEl = element.querySelector<HTMLElement>(REPEAT_SELECTOR);
  const previousDisplay = repeatEl?.style.display ?? '';

  // One capture for everything: html2canvas clones the whole page on every call, which is what
  // made capturing each section separately slow. The repeated strip is shown during the capture
  // so it can be cut out of the same image.
  let canvas: HTMLCanvasElement;
  let regions: Array<Region>;
  let strip: Region | null = null;
  try {
    if (repeatEl) repeatEl.style.display = 'block';
    const origin = element.getBoundingClientRect();
    const toPx = (rect: DOMRect): Region => ({
      top: Math.round((rect.top - origin.top) * SCALE),
      height: Math.round(rect.height * SCALE),
    });
    if (repeatEl) strip = toPx(repeatEl.getBoundingClientRect());

    // A block runs to the start of the next one, keeping the spacing between sections.
    const blocks = Array.from(element.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)).map((b) =>
      toPx(b.getBoundingClientRect()),
    );
    const total = Math.round(origin.height * SCALE);
    regions = blocks.length
      ? blocks.map((b, i) => ({
          top: b.top,
          height: (i + 1 < blocks.length ? blocks[i + 1].top : Math.min(total, b.top + b.height)) - b.top,
        }))
      : [{ top: strip ? strip.top + strip.height : 0, height: total - (strip ? strip.top + strip.height : 0) }];

    canvas = await html2canvas(element, { scale: SCALE, backgroundColor: '#ffffff', useCORS: true });
  } finally {
    if (repeatEl) repeatEl.style.display = previousDisplay;
  }

  // Page geometry in capture pixels.
  const pxPerMm = canvas.width / contentWidthMm;
  const pageBottom = Math.floor((pageHeight - marginMm * 2 - FOOTER_MM) * pxPerMm);
  const stripSpace = strip ? strip.height + Math.round(GAP_MM * pxPerMm) : 0;
  const pages = planPages(regions, { firstTop: 0, laterTop: stripSpace, pageBottom });

  // One JPEG per page: far quicker to encode than PNG, and a much smaller file to upload.
  const page = document.createElement('canvas');
  page.width = canvas.width;
  const ctx = page.getContext('2d');
  pages.forEach((slices, index) => {
    const used = slices[slices.length - 1].y + slices[slices.length - 1].height;
    page.height = Math.max(1, used);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, page.width, page.height);
    if (index > 0 && strip) {
      ctx.drawImage(canvas, 0, strip.top, canvas.width, strip.height, 0, 0, canvas.width, strip.height);
    }
    slices.forEach((s) =>
      ctx.drawImage(canvas, 0, s.sourceTop, canvas.width, s.height, 0, s.y, canvas.width, s.height),
    );
    if (index > 0) pdf.addPage();
    pdf.addImage(
      page.toDataURL('image/jpeg', JPEG_QUALITY),
      'JPEG',
      marginMm,
      marginMm,
      contentWidthMm,
      used / pxPerMm,
    );
  });

  const count = pdf.getNumberOfPages();
  for (let n = 1; n <= count; n++) {
    pdf.setPage(n);
    const lineY = pageHeight - marginMm - FOOTER_MM + 2;
    pdf.setDrawColor(180, 190, 200);
    pdf.line(marginMm, lineY, pageWidth - marginMm, lineY);
    pdf.setFontSize(8);
    pdf.setTextColor(90, 90, 90);
    if (footerText) pdf.text(footerText, marginMm, lineY + 4.5);
    pdf.text(`Page ${n} of ${count}`, pageWidth - marginMm, lineY + 4.5, { align: 'right' });
  }

  return pdf;
}

/** Renders as {@link renderElementToPdf} and saves the file. */
export async function downloadElementAsPdf(element: HTMLElement, fileName: string, options?: PdfLayoutOptions) {
  const pdf = await renderElementToPdf(element, options);
  pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}
