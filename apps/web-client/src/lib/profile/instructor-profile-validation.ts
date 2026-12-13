export type InstructorSocialLinks = {
  website: string;
  facebook: string;
  youtube: string;
  twitter: string;
  linkedin: string;
};

export type InstructorProfileFieldErrors = {
  displayName?: string;
  headline?: string;
  bio?: string;
  slug?: string;
  socialLinks?: Partial<Record<keyof InstructorSocialLinks, string>>;
};

type InstructorProfileTextField = 'displayName' | 'headline' | 'bio' | 'slug';

type InstructorProfileValues = {
  displayName: string;
  headline: string;
  bio: string;
  slug: string;
  socialLinks: InstructorSocialLinks;
};

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateInstructorProfile(values: InstructorProfileValues): InstructorProfileFieldErrors {
  const errors: InstructorProfileFieldErrors = {};
  const displayNameLength = values.displayName.trim().length;
  if (displayNameLength < 2 || displayNameLength > 80) {
    errors.displayName = 'Tên hiển thị phải có từ 2 đến 80 ký tự.';
  }

  if (values.headline.trim().length > 160) errors.headline = 'Mô tả chuyên môn tối đa 160 ký tự.';
  if (values.bio.trim().length > 3000) errors.bio = 'Tiểu sử tối đa 3000 ký tự.';

  const slug = values.slug.trim();
  if (slug.length > 100) errors.slug = 'Slug tối đa 100 ký tự.';
  else if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    errors.slug = 'Slug chỉ dùng chữ thường, số và dấu gạch ngang.';
  }

  const socialLinkErrors: NonNullable<InstructorProfileFieldErrors['socialLinks']> = {};
  for (const [key, value] of Object.entries(values.socialLinks) as Array<[keyof InstructorSocialLinks, string]>) {
    if (value.trim() && !isHttpUrl(value.trim())) {
      socialLinkErrors[key] = 'Liên kết phải bắt đầu bằng http:// hoặc https://.';
    }
  }
  if (Object.keys(socialLinkErrors).length) errors.socialLinks = socialLinkErrors;
  return errors;
}

export function mapInstructorProfileError(message: string): { field: InstructorProfileTextField; message: string } | null {
  const normalized = message.toLocaleLowerCase();
  if (normalized.includes('slug') && /(tồn tại|ton tai|already|exist)/.test(normalized)) {
    return { field: 'slug', message: 'Slug này đã được sử dụng.' };
  }
  if (normalized.includes('tên hiển thị') || normalized.includes('ten hien thi') || normalized.includes('display name')) {
    return { field: 'displayName', message: 'Tên hiển thị phải có từ 2 đến 80 ký tự.' };
  }
  if (normalized.includes('headline') || normalized.includes('mô tả chuyên môn')) {
    return { field: 'headline', message: 'Mô tả chuyên môn tối đa 160 ký tự.' };
  }
  if (normalized.includes('giới thiệu') || normalized.includes('gioi thieu') || normalized.includes('bio')) {
    return { field: 'bio', message: 'Tiểu sử tối đa 3000 ký tự.' };
  }
  return null;
}
