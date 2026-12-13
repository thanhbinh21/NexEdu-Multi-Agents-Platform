import { describe, expect, it } from 'vitest';
import { mapInstructorProfileError, validateInstructorProfile } from './instructor-profile-validation';

describe('instructor profile validation', () => {
  it('accepts optional profile fields and blank social links', () => {
    expect(validateInstructorProfile({
      displayName: 'Creator One',
      headline: '',
      bio: '',
      slug: '',
      socialLinks: { website: '', facebook: '', youtube: '', twitter: '', linkedin: '' },
    })).toEqual({});
  });

  it('returns errors against the fields that need correction', () => {
    expect(validateInstructorProfile({
      displayName: 'A',
      headline: 'h'.repeat(161),
      bio: 'b'.repeat(3001),
      slug: 'Not a slug',
      socialLinks: { website: 'ftp://example.test', facebook: '', youtube: '', twitter: '', linkedin: '' },
    })).toEqual({
      displayName: 'Tên hiển thị phải có từ 2 đến 80 ký tự.',
      headline: 'Mô tả chuyên môn tối đa 160 ký tự.',
      bio: 'Tiểu sử tối đa 3000 ký tự.',
      slug: 'Slug chỉ dùng chữ thường, số và dấu gạch ngang.',
      socialLinks: { website: 'Liên kết phải bắt đầu bằng http:// hoặc https://.' },
    });
  });

  it('maps server-side slug conflicts to the slug field', () => {
    expect(mapInstructorProfileError('Slug da ton tai')).toEqual({
      field: 'slug',
      message: 'Slug này đã được sử dụng.',
    });
  });
});
