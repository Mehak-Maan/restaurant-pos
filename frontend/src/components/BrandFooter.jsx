import { getBrandFooterText } from '../config/brand.js';

export function BrandFooter({ compact = false, className = '' }) {
  return (
    <footer
      className={`text-center text-xs text-[var(--pos-muted)] leading-relaxed break-words ${className}`}
    >
      {getBrandFooterText({ compact })}
    </footer>
  );
}

export default BrandFooter;
