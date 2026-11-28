import { describe, expect, it } from 'vitest';
import { buildCreatorCsv } from './creator-csv';

describe('buildCreatorCsv', () => {
  it('exports spreadsheet-controlled values as text and preserves CSV quoting', () => {
    const csv = buildCreatorCsv(['Tên', 'Ghi chú'], [
      ['=1+1', '  +SUM(A1:A2)'],
      ['-1', '@cmd'],
      ['\t=1+1', 'Tên, "mới"\nDòng 2'],
    ]);

    expect(csv).toBe('\uFEFF"Tên","Ghi chú"\r\n"\'=1+1","\'  +SUM(A1:A2)"\r\n"\'-1","\'@cmd"\r\n"\'\t=1+1","Tên, ""mới""\nDòng 2"');
  });
});
