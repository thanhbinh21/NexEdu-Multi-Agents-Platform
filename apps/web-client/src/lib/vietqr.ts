// shortcut: aliases mirror the local VietQR bank directory snapshot; refresh when that directory changes.
const BANKS = [
  { bin: '970415', names: ['ICB', 'VietinBank', 'Ngân hàng TMCP Công thương Việt Nam'] },
  { bin: '970436', names: ['VCB', 'Vietcombank', 'Ngân hàng TMCP Ngoại Thương Việt Nam'] },
  { bin: '970418', names: ['BIDV', 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam'] },
  { bin: '970405', names: ['VBA', 'Agribank', 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam'] },
  { bin: '970448', names: ['OCB', 'Ngân hàng TMCP Phương Đông'] },
  { bin: '970422', names: ['MB', 'MBBank', 'Ngân hàng TMCP Quân đội'] },
  { bin: '970407', names: ['TCB', 'Techcombank', 'Ngân hàng TMCP Kỹ thương Việt Nam'] },
  { bin: '970416', names: ['ACB', 'Ngân hàng TMCP Á Châu'] },
  { bin: '970432', names: ['VPB', 'VPBank', 'Ngân hàng TMCP Việt Nam Thịnh Vượng'] },
  { bin: '970423', names: ['TPB', 'TPBank', 'Ngân hàng TMCP Tiên Phong'] },
  { bin: '970403', names: ['STB', 'Sacombank', 'Ngân hàng TMCP Sài Gòn Tài Lộc', 'Ngân hàng TMCP Sài Gòn Thương Tín'] },
  { bin: '970437', names: ['HDB', 'HDBank', 'Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh'] },
  { bin: '970454', names: ['VCCB', 'VietCapitalBank', 'Ngân hàng TMCP Bản Việt'] },
  { bin: '970429', names: ['SCB', 'Ngân hàng TMCP Sài Gòn'] },
  { bin: '970441', names: ['VIB', 'Ngân hàng TMCP Quốc tế Việt Nam'] },
  { bin: '970443', names: ['SHB', 'Ngân hàng TMCP Sài Gòn - Hà Nội'] },
  { bin: '970431', names: ['EIB', 'Eximbank', 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam'] },
  { bin: '970426', names: ['MSB', 'Ngân hàng TMCP Hàng Hải'] },
  { bin: '546034', names: ['CAKE', 'CAKE', 'TMCP Việt Nam Thịnh Vượng - Ngân hàng số CAKE by VPBank'] },
  { bin: '546035', names: ['Ubank', 'Ubank', 'TMCP Việt Nam Thịnh Vượng - Ngân hàng số Ubank by VPBank'] },
  { bin: '963388', names: ['TIMO', 'Timo', 'Ngân hàng số Timo by Ban Viet Bank (Timo by Ban Viet Bank)'] },
  { bin: '970400', names: ['SGICB', 'SaigonBank', 'Ngân hàng TMCP Sài Gòn Công Thương'] },
  { bin: '970409', names: ['BAB', 'BacABank', 'Ngân hàng TMCP Bắc Á'] },
  { bin: '970412', names: ['PVCB', 'PVcomBank', 'Ngân hàng TMCP Đại Chúng Việt Nam'] },
  { bin: '970414', names: ['MBV', 'Ngân hàng TNHH MTV Việt Nam Hiện Đại'] },
  { bin: '970419', names: ['NCB', 'Ngân hàng TMCP Quốc Dân'] },
  { bin: '970424', names: ['SHBVN', 'ShinhanBank', 'Ngân hàng TNHH MTV Shinhan Việt Nam'] },
  { bin: '970425', names: ['ABB', 'ABBANK', 'Ngân hàng TMCP An Bình'] },
  { bin: '970427', names: ['VAB', 'VietABank', 'Ngân hàng TMCP Việt Á'] },
  { bin: '970428', names: ['NAB', 'NamABank', 'Ngân hàng TMCP Nam Á'] },
  { bin: '970430', names: ['PGB', 'PGBank', 'Ngân hàng TMCP Thịnh vượng và Phát triển'] },
  { bin: '970433', names: ['VIETBANK', 'VietBank', 'Ngân hàng TMCP Việt Nam Thương Tín'] },
  { bin: '970438', names: ['BVB', 'BaoVietBank', 'Ngân hàng TMCP Bảo Việt'] },
  { bin: '970440', names: ['SEAB', 'SeABank', 'Ngân hàng TMCP Đông Nam Á'] },
  { bin: '970446', names: ['COOPBANK', 'Ngân hàng Hợp tác xã Việt Nam'] },
  { bin: '970449', names: ['LPB', 'LPBank', 'Ngân hàng TMCP Lộc Phát Việt Nam'] },
  { bin: '970452', names: ['KLB', 'KienLongBank', 'Ngân hàng TMCP Kiên Long'] },
  { bin: '668888', names: ['KBank', 'Ngân hàng Đại chúng TNHH Kasikornbank'] },
  { bin: '970444', names: ['CBB', 'CBBank', 'Ngân hàng Thương mại trách nhiệm hữu hạn một thành viên Ngoại thương Công nghệ số (Vietcombank Neo Limited)'] },
  { bin: '422589', names: ['CIMB', 'Ngân hàng TNHH MTV CIMB Việt Nam'] },
  { bin: '970434', names: ['IVB', 'IndovinaBank', 'Ngân hàng TNHH Indovina'] },
  { bin: '970457', names: ['WVN', 'Woori', 'Ngân hàng TNHH MTV Woori Việt Nam'] },
  { bin: '970462', names: ['KBHN', 'KookminHN', 'Ngân hàng Kookmin - Chi nhánh Hà Nội', 'Kookmin Bank'] },
  { bin: '970463', names: ['KBHCM', 'KookminHCM', 'Ngân hàng Kookmin - Chi nhánh Thành phố Hồ Chí Minh', 'Kookmin Bank'] },
] as const;

const UUID_PATTERN = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function normalizeBankName(name: string) {
  return name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tlv(id: string, value: string) {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function crc16(value: string) {
  let crc = 0xffff;
  for (let index = 0; index < value.length; index += 1) {
    crc ^= value.charCodeAt(index) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function resolveVietQrBankBin(bankName: string): string | null {
  if (typeof bankName !== 'string') return null;
  const normalizedName = normalizeBankName(bankName);
  if (!normalizedName) return null;

  const bins = new Set(BANKS
    .filter((bank) => bank.names.some((name) => normalizeBankName(name) === normalizedName))
    .map((bank) => bank.bin));
  return bins.size === 1 ? [...bins][0] : null;
}

type PayoutVietQrResult =
  | { ok: true; payload: string; reference: string }
  | { ok: false; reason: 'bank' | 'account' | 'amount' | 'memo' | 'payout-id' };

const DEMO_BANK_ID = 'NEXEDU';
const DEMO_ACCOUNT_ALIAS = 'DEMO';
const MEMO_PATTERN = /^[A-Za-z0-9 ]{1,95}$/;

function isValidVietQrAmount(amountVnd: number) {
  return Number.isSafeInteger(amountVnd) && amountVnd > 0 && String(amountVnd).length <= 13;
}

function encodeVietQrPayload(input: {
  bankId: string;
  account: string;
  amountVnd: number;
  memo: string;
  reference?: string;
}) {
  const accountInfo = `${tlv('00', 'A000000727')}${tlv('01', `${tlv('00', input.bankId)}${tlv('01', input.account)}`)}${tlv('02', 'QRIBFTTA')}`;
  const transferDetails = `${input.reference ? tlv('05', input.reference) : ''}${tlv('08', input.memo)}`;
  if (accountInfo.length > 99 || transferDetails.length > 99) return null;
  const body = [
    tlv('00', '01'),
    tlv('01', '12'),
    tlv('38', accountInfo),
    tlv('53', '704'),
    tlv('54', String(input.amountVnd)),
    tlv('58', 'VN'),
    tlv('62', transferDetails),
  ].join('');
  const checksumInput = `${body}6304`;
  return `${checksumInput}${crc16(checksumInput)}`;
}

export function buildDemoVietQrPayload(amountVnd: number, memo: string): string | null {
  if (!isValidVietQrAmount(amountVnd) || typeof memo !== 'string'
    || !MEMO_PATTERN.test(memo) || !/[A-Za-z0-9]/.test(memo)) return null;
  return encodeVietQrPayload({
    bankId: DEMO_BANK_ID,
    account: DEMO_ACCOUNT_ALIAS,
    amountVnd,
    memo,
  });
}

export function buildPayoutVietQrPayload(input: {
  bankName: string;
  accountNumber: string;
  amountVnd: number;
  payoutId: string;
  memo: string;
}): PayoutVietQrResult {
  const bin = resolveVietQrBankBin(input.bankName);
  if (!bin) return { ok: false, reason: 'bank' };
  if (!/^\d{8,19}$/.test(input.accountNumber)) return { ok: false, reason: 'account' };
  if (!isValidVietQrAmount(input.amountVnd)) return { ok: false, reason: 'amount' };
  if (typeof input.memo !== 'string' || !MEMO_PATTERN.test(input.memo) || !/[A-Za-z0-9]/.test(input.memo)) {
    return { ok: false, reason: 'memo' };
  }
  if (!UUID_PATTERN.test(input.payoutId)) return { ok: false, reason: 'payout-id' };

  const reference = BigInt(`0x${input.payoutId.replace(/-/g, '')}`).toString(36).toUpperCase();
  if (reference.length > 25) return { ok: false, reason: 'payout-id' };
  const payload = encodeVietQrPayload({
    bankId: bin,
    account: input.accountNumber,
    amountVnd: input.amountVnd,
    memo: input.memo,
    reference,
  });
  return payload ? { ok: true, reference, payload } : { ok: false, reason: 'memo' };
}
