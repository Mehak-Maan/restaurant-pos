export const BRAND_NAME = 'Gen-Z Tech';

export const LOGO_SIZE_FULL = 40;
export const LOGO_SIZE_COMPACT = 32;

export function getBrandFooterText({
  compact = false,
  year = new Date().getFullYear(),
} = {}) {
  if (compact) {
    return `© ${year} · Powered by ${BRAND_NAME}`;
  }
  return `© ${year} ${BRAND_NAME}. All rights reserved. · Powered by ${BRAND_NAME}`;
}
