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
const GAP_MM = 2;

const render = (el: HTMLElement) => html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true });

/**
 * Renders an element as an A4 portrait PDF.
 *
 * Children marked `data-pdf-block` are laid out one after another and are only split across a
 * page break when a single block is taller than a page. An element marked `data-pdf-repeat`
 * (e.g. a patient name strip) is left out of the first page and drawn at the top of every later
 * page. Pages get a footer with `footerText` (default: the element's `data-pdf-footer`) and "Page x of y". Without blocks the whole element
 * is one block.
 */
export async function renderElementToPdf(
  element: HTMLElement,
  { footerText = element.dataset.pdfFooter ?? '', marginMm = 10 }: PdfLayoutOptions = {},
): Promise<jsPDF> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const footerHeight = 8;
  const contentWidth = pageWidth - marginMm * 2;
  const bottom = pageHeight - marginMm - footerHeight;

  const blocks = Array.from(element.querySelectorAll<HTMLElement>(BLOCK_SELECTOR));
  const repeatEl = element.querySelector<HTMLElement>(REPEAT_SELECTOR);

  // Hidden on screen and on page 1; shown only while it is captured.
  let repeat: { data: string; height: number } | null = null;
  if (repeatEl) {
    const previous = repeatEl.style.display;
    repeatEl.style.display = 'block';
    const canvas = await render(repeatEl);
    repeatEl.style.display = previous;
    repeat = { data: canvas.toDataURL('image/png'), height: (canvas.height * contentWidth) / canvas.width };
  }

  let y = marginMm;
  const newPage = () => {
    pdf.addPage();
    y = marginMm;
    if (repeat) {
      pdf.addImage(repeat.data, 'PNG', marginMm, y, contentWidth, repeat.height);
      y += repeat.height + GAP_MM;
    }
  };

  for (const block of blocks.length ? blocks : [element]) {
    const canvas = await render(block);
    const height = (canvas.height * contentWidth) / canvas.width;
    const data = canvas.toDataURL('image/png');

    if (y + height > bottom && y > marginMm + (repeat ? repeat.height + GAP_MM : 0)) newPage();

    if (y + height <= bottom) {
      pdf.addImage(data, 'PNG', marginMm, y, contentWidth, height);
      y += height + GAP_MM;
      continue;
    }

    // Taller than the space left on an empty page: slice it across pages.
    const pxPerMm = canvas.width / contentWidth;
    let offsetMm = 0;
    while (offsetMm < height) {
      const sliceMm = Math.min(bottom - y, height - offsetMm);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = Math.max(1, Math.round(sliceMm * pxPerMm));
      slice
        .getContext('2d')
        ?.drawImage(
          canvas,
          0,
          Math.round(offsetMm * pxPerMm),
          canvas.width,
          slice.height,
          0,
          0,
          canvas.width,
          slice.height,
        );
      pdf.addImage(slice.toDataURL('image/png'), 'PNG', marginMm, y, contentWidth, sliceMm);
      offsetMm += sliceMm;
      y += sliceMm + GAP_MM;
      if (offsetMm < height) newPage();
    }
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    const lineY = pageHeight - marginMm - footerHeight + 2;
    pdf.setDrawColor(180, 190, 200);
    pdf.line(marginMm, lineY, pageWidth - marginMm, lineY);
    pdf.setFontSize(8);
    pdf.setTextColor(90, 90, 90);
    if (footerText) pdf.text(footerText, marginMm, lineY + 4.5);
    pdf.text(`Page ${page} of ${pages}`, pageWidth - marginMm, lineY + 4.5, { align: 'right' });
  }

  return pdf;
}

/** True when the element is laid out for {@link renderElementToPdf} (it has `data-pdf-block` sections). */
export function hasPdfBlocks(element: HTMLElement) {
  return !!element.querySelector(BLOCK_SELECTOR);
}

/** Renders as {@link renderElementToPdf} and saves the file. */
export async function downloadElementAsPdf(element: HTMLElement, fileName: string, options?: PdfLayoutOptions) {
  const pdf = await renderElementToPdf(element, options);
  pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}
