import { useState } from 'react';
import gzLogo from '../assets/gz-icon.png';
import {
  BRAND_NAME,
  LOGO_SIZE_COMPACT,
  LOGO_SIZE_FULL,
  getBrandFooterText,
} from '../config/brand.js';

export function BrandFooter({ compact = false, className = '' }) {
  const [imgError, setImgError] = useState(false);
  const logoSize = compact ? LOGO_SIZE_COMPACT : LOGO_SIZE_FULL;

  return (
    <footer
      className={`flex items-center justify-center gap-[10px] text-center text-xs text-[var(--pos-muted)] leading-relaxed ${className}`}
    >
      {!imgError && (
        <img
          src={gzLogo}
          alt={BRAND_NAME}
          width={logoSize}
          height={logoSize}
          loading="lazy"
          draggable={false}
          onError={() => setImgError(true)}
          style={{ width: `${logoSize}px`, height: `${logoSize}px` }}
          className="shrink-0 object-contain select-none"
        />
      )}
      <span className="min-w-0 break-words">{getBrandFooterText({ compact })}</span>
    </footer>
  );
}

export default BrandFooter;
