import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LAM_RESOURCES, LAM_CATEGORIES, LAM_UPLOADS_PATH, lamResourceUrl, formatFileSize } from './lamResources';

// Links published on the old WordPress page (https://slyvester.havischools.com/lam-resources/).
const OLD_SITE_LINKS = [
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/1a.-Mastering-Proprietary-LMS-Case-Study-ActiveShelf-Libtech.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/1b.-Library-Automation-Masterclass-Backend-operations-with-ActiveShelfe-Libtech.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/1c.-Key-Considerations-for-Selecting-an-ILS-for-Library-Automation-LAM-Libtech.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/2.-Mastering-Opensource-LMS-Case-Study-Koha-Jeremiah-Ugwulebo.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/3a.-Innovative-Library-Solutions-ILMS-Implementation-and-Usage-Sarah-Gyang.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/3b.-NewGenLib-What-you-need-to-know-Sarah-Gyang.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/4.-Innovative-Library-Services-Low-budget-Automation-Strategies-Sylvester-Ebhonu.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/5.-Starting-a-Profitable-Career-in-Automation-and-Innovation-in-Libraries-Patrick-Agwu.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/6.-LIBRARY-AUTOMATION-MASTERCLASS-ASSIGNMENTS-1-to-3.pdf',
  'https://thedigital-librarian.com/wp-content/uploads/2024/08/LAM-Brochure-Programme_compressed.pdf'
];

const publicFile = (url: string) => path.join(process.cwd(), 'public', decodeURIComponent(url));

describe('LAM resources', () => {
  it('lists all 10 documents (129 pages) with unique ids and files', () => {
    expect(LAM_RESOURCES).toHaveLength(10);
    expect(new Set(LAM_RESOURCES.map(r => r.id)).size).toBe(10);
    expect(new Set(LAM_RESOURCES.map(r => r.file)).size).toBe(10);
    expect(LAM_RESOURCES.reduce((s, r) => s + r.pages, 0)).toBe(129);
  });

  it('groups documents into the three requested categories', () => {
    expect(LAM_CATEGORIES.map(c => c.title)).toEqual([
      'Training and presentation materials', 'Practical assignments', 'Programme brochure'
    ]);
    const count = (id: string) => LAM_RESOURCES.filter(r => r.category === id).length;
    expect([count('training'), count('assignments'), count('brochure')]).toEqual([8, 1, 1]);
  });

  it('serves every document at exactly its old-site URL path (backward compatible)', () => {
    const newPaths = LAM_RESOURCES.map(lamResourceUrl).sort();
    const oldPaths = OLD_SITE_LINKS.map(u => new URL(u).pathname).sort();
    expect(newPaths).toEqual(oldPaths);
    expect(LAM_UPLOADS_PATH).toBe('/wp-content/uploads/2024/08/');
  });

  for (const r of LAM_RESOURCES) {
    it(`file exists, is a complete PDF and matches its recorded size: ${r.file}`, () => {
      const file = publicFile(lamResourceUrl(r));
      expect(fs.existsSync(file)).toBe(true);
      const bytes = fs.readFileSync(file);
      expect(bytes.length).toBe(r.sizeBytes);
      expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(bytes.subarray(-64).toString('latin1')).toContain('%%EOF');
      expect(r.pages).toBeGreaterThan(0);
    });
  }

  it('publishes only the redacted assignments PDF (no personal demo login)', () => {
    const a = LAM_RESOURCES.find(r => r.id === 'lam-6')!;
    const published = fs.readFileSync(publicFile(lamResourceUrl(a)));
    // The redacted copy is a rebuilt file; the unredacted original was 228,511 bytes.
    expect(published.length).toBe(879431);
    expect(published.length).not.toBe(228511);
    expect(a.note).toMatch(/personal login details have been removed/i);
  });

  it('records presenters for all presentations and the assignments', () => {
    for (const r of LAM_RESOURCES.filter(r => r.category !== 'brochure')) expect(r.presenter, r.id).toBeTruthy();
  });

  it('formats file sizes for display', () => {
    expect(formatFileSize(228511)).toBe('223 KB');
    expect(formatFileSize(2544462)).toBe('2.4 MB');
  });
});
