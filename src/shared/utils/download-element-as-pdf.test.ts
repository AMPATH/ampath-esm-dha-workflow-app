// jsPDF ships as ESM, which Jest does not transform here; only the layout is under test.
jest.mock('jspdf', () => jest.fn());
jest.mock('html2canvas', () => jest.fn());

import { planPages } from './download-element-as-pdf';

describe('planPages', () => {
  const geometry = { firstTop: 0, laterTop: 20, pageBottom: 100 };

  it('keeps regions on one page while they fit', () => {
    const pages = planPages(
      [
        { top: 0, height: 40 },
        { top: 40, height: 50 },
      ],
      geometry,
    );
    expect(pages).toEqual([
      [
        { sourceTop: 0, height: 40, y: 0 },
        { sourceTop: 40, height: 50, y: 40 },
      ],
    ]);
  });

  it('moves a region that would straddle the break to the next page, below the repeated strip', () => {
    const pages = planPages(
      [
        { top: 0, height: 60 },
        { top: 60, height: 50 },
      ],
      geometry,
    );
    expect(pages).toEqual([[{ sourceTop: 0, height: 60, y: 0 }], [{ sourceTop: 60, height: 50, y: 20 }]]);
  });

  it('splits only a region taller than a page', () => {
    const pages = planPages([{ top: 0, height: 250 }], geometry);
    expect(pages).toEqual([
      [{ sourceTop: 0, height: 100, y: 0 }],
      [{ sourceTop: 100, height: 80, y: 20 }],
      [{ sourceTop: 180, height: 70, y: 20 }],
    ]);
  });

  it('moves a region taller than a page to a fresh page, then splits it', () => {
    const pages = planPages(
      [
        { top: 0, height: 30 },
        { top: 30, height: 150 },
      ],
      geometry,
    );
    // The tall region cannot fit anywhere whole, so it moves to a fresh page and is split there.
    expect(pages[0]).toEqual([{ sourceTop: 0, height: 30, y: 0 }]);
    expect(pages[1]).toEqual([{ sourceTop: 30, height: 80, y: 20 }]);
    expect(pages[2]).toEqual([{ sourceTop: 110, height: 70, y: 20 }]);
  });

  it('ignores empty regions and never returns an empty page', () => {
    expect(planPages([{ top: 0, height: 0 }], geometry)).toEqual([]);
  });
});
