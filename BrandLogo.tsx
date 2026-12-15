import React from 'react';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-md',
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-11 h-11 rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden shadow-xs ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/logo-ruang-cerita-v2_81559f26.png"
        alt="Logo Kala Note"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain"
      />
    </span>
  );
};

export const RuangCeritaLegacyLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border border-[#EAD2D6] dark:border-[#614F66] bg-[#3F3242] dark:bg-[#4B3C4F] shadow-xs ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        className="w-[74%] h-[74%]"
      >
        {/* Warm gold halo crescent */}
        <path
          d="M8.5 11.2C11.5 8.1 15.6 7.4 18 9.2C20.4 7.4 24.5 8.1 27.5 11.2"
          stroke="#D8B467"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Open book pages in soft rose-ivory */}
        <path
          d="M7.5 13.5C11 12.2 14.8 12.7 18 14.7C21.2 12.7 25 12.2 28.5 13.5V25.5C25 24.3 21.2 24.8 18 26.7C14.8 24.8 11 24.3 7.5 25.5V13.5Z"
          fill="#FFF9FA"
        />
        {/* Right page soft pink tint */}
        <path
          d="M18 14.7C21.2 12.7 25 12.2 28.5 13.5V25.5C25 24.3 21.2 24.8 18 26.7V14.7Z"
          fill="#FDADB3"
          fillOpacity="0.48"
        />
        {/* Center spine */}
        <path
          d="M18 14.7V26.7"
          stroke="#3F3242"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Soft writing lines */}
        <path
          d="M10.6 17.5H15.2M10.6 20.5H14.5M20.8 17.5H25.4"
          stroke="#3F3242"
          strokeOpacity="0.58"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        {/* Gentle petal / nib spark accent */}
        <path
          d="M23.5 21.4C24.4 19.8 25.9 19.3 26.7 20.2C27.5 21.1 26.8 22.8 24.9 23.2C23.8 23.4 23.1 22.3 23.5 21.4Z"
          fill="#FDADB3"
        />
      </svg>
    </span>
  );
};

export const MuslimahWfhLogo: React.FC<BrandLogoProps> = ({
  size = 'xs',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border border-[#EAD2D6] bg-[#FFFFFF] overflow-hidden shadow-xs ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/photo_2026-12-10_19-21-48_435c8026.jpg"
        alt="Logo Muslimah WFH"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain"
      />
    </span>
  );
};

interface CollaborationFooterBadgeProps {
  className?: string;
  tagline?: string;
}

export const CollaborationFooterBadge: React.FC<CollaborationFooterBadgeProps> = ({
  className = '',
  tagline = 'Catat momennya, abadikan ceritanya.',
}) => {
  return (
    <div
      className={`w-full text-center flex flex-col items-center justify-center gap-1.5 ${className}`}
    >
      {tagline && (
        <p className="font-display text-xs sm:text-[13px] font-medium text-[#3F3242] dark:text-[#F9F2F4] tracking-tight">
          {tagline}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#615165] dark:text-[#DDD0D9]">
        <span>Kolaborasi</span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
          <MuslimahWfhLogo size="xs" />
          <span>Muslimah WFH</span>
        </span>
        <span className="font-semibold text-[#8C621C] dark:text-[#D8B467]" aria-hidden="true">
          ×
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
          <BrandLogo size="xs" />
          <span>Kala Note</span>
        </span>
      </div>
    </div>
  );
};
