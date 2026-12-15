import { describe, expect, it } from 'vitest';
import { buildPayoutVietQrPayload, resolveVietQrBankBin } from './vietqr';

function tlv(id: string, value: string) {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function crc16(value: string) {
  let crc = 0xffff;
  for (const character of value) {
    crc ^= character.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parseTlvFields(value: string) {
  const fields = new Map<string, string>();
  for (let offset = 0; offset < value.length;) {
    const id = value.slice(offset, offset + 2);
    const length = Number(value.slice(offset + 2, offset + 4));
    const fieldStart = offset + 4;
    const fieldEnd = fieldStart + length;
    if (!/^\d{2}$/.test(id) || !Number.isInteger(length) || fieldEnd > value.length) throw new Error('Invalid TLV');
    fields.set(id, value.slice(fieldStart, fieldEnd));
    offset = fieldEnd;
  }
  return fields;
}

describe('VietQR bank resolution', () => {
  it('resolves official names and common aliases without guessing ambiguous names', () => {
    expect(resolveVietQrBankBin('Ngân hàng TMCP Ngoại Thương Việt Nam')).toBe('970436');
    expect(resolveVietQrBankBin('Techcom Bank')).toBe('970407');
    expect(resolveVietQrBankBin('Ngân hàng TMCP Sài Gòn Thương Tín')).toBe('970403');
    expect(resolveVietQrBankBin('Ngân hàng TMCP Sài Gòn Tài Lộc')).toBe('970403');
    expect(resolveVietQrBankBin('Kookmin Bank')).toBeNull();
    expect(resolveVietQrBankBin('Unknown Bank')).toBeNull();
  });
});

describe('buildPayoutVietQrPayload', () => {
  it('builds a dynamic account-transfer payload with bounded deterministic reference and valid CRC', () => {
    const input = {
      bankName: 'VCB',
      accountNumber: '0123456789',
      amountVnd: 12500,
      payoutId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      memo: 'NX0123456789ABCDEF0123456789ABCDEF',
    };
    const result = buildPayoutVietQrPayload(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.reference).toMatch(/^[0-9A-Z]{1,25}$/);
    expect(buildPayoutVietQrPayload(input)).toEqual(result);
    const accountInfo = `${tlv('00', 'A000000727')}${tlv('01', `${tlv('00', '970436')}${tlv('01', input.accountNumber)}`)}${tlv('02', 'QRIBFTTA')}`;
    const transferDetails = `${tlv('05', result.reference)}${tlv('08', input.memo)}`;
    const body = [
      tlv('00', '01'),
      tlv('01', '12'),
      tlv('38', accountInfo),
      tlv('53', '704'),
      tlv('54', '12500'),
      tlv('58', 'VN'),
      tlv('62', transferDetails),
    ].join('');

    expect(result.payload).toBe(`${body}6304${crc16(`${body}6304`)}`);
    expect(crc16('123456789')).toBe('29B1');

    const publishedSample = '00020101021238560010A0000007270126000697041501121133666688880208QRIBFTTA53037045405790005802VN62220818Ung Ho Quy Vac Xin63043ACF';
    expect(publishedSample.endsWith(`6304${crc16(publishedSample.slice(0, -4))}`)).toBe(true);
  });

  it('fails closed for unknown banks and invalid account, amount, or payout identity', () => {
    const valid = {
      bankName: 'Vietcombank',
      accountNumber: '0123456789',
      amountVnd: 12500,
      payoutId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      memo: 'NX0123456789ABCDEF0123456789ABCDEF',
    };

    expect(buildPayoutVietQrPayload({ ...valid, bankName: 'Unknown Bank' })).toMatchObject({ ok: false, reason: 'bank' });
    expect(buildPayoutVietQrPayload({ ...valid, accountNumber: '12345678901234567890' })).toMatchObject({ ok: false, reason: 'account' });
    expect(buildPayoutVietQrPayload({ ...valid, amountVnd: 12.5 })).toMatchObject({ ok: false, reason: 'amount' });
    expect(buildPayoutVietQrPayload({ ...valid, payoutId: 'not-a-uuid' })).toMatchObject({ ok: false, reason: 'payout-id' });
    expect(buildPayoutVietQrPayload({ ...valid, memo: 'Invalid memo!' })).toMatchObject({ ok: false, reason: 'memo' });
  });

  it.each([
    ['Vietcombank', '970436', '0012345678', 200000, '92211522-0fdd-4c0c-a3f1-e48506babd21', 'NX16572CFCC731438F9FB252A8A69A83F5'],
    ['ACB', '970416', '009876543210', 123000, '430712ab-f5da-4cd4-8dc6-a944fbc83765', 'NX430712ABF5DA4CD48DC6A944FBC83765'],
  ] as const)('encodes the requested %s destination, amount and memo', (bankName, bin, accountNumber, amountVnd, payoutId, memo) => {
    const result = buildPayoutVietQrPayload({ bankName, accountNumber, amountVnd, payoutId, memo });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const fields = parseTlvFields(result.payload.slice(0, -8));
    const accountInfo = parseTlvFields(fields.get('38')!);
    const beneficiary = parseTlvFields(accountInfo.get('01')!);
    const transferDetails = parseTlvFields(fields.get('62')!);
    expect(beneficiary.get('00')).toBe(bin);
    expect(beneficiary.get('01')).toBe(accountNumber);
    expect(fields.get('54')).toBe(String(amountVnd));
    expect(transferDetails.get('08')).toBe(memo);
    expect(result.payload).not.toContain('NEXEDU');
    expect(result.payload).not.toContain('DEMO');
    expect(result.payload.slice(-4)).toBe(crc16(result.payload.slice(0, -4)));
  });
});
