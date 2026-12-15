import React from 'react';

interface OrganicBackdropProps {
  variant?: 'workspace' | 'login';
}

export const OrganicBackdrop: React.FC<OrganicBackdropProps> = ({
  variant = 'workspace',
}) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Top-right soft pink & plum botanical branch */}
      <svg
        viewBox="0 0 360 320"
        fill="none"
        className={`absolute -top-6 -right-8 w-[240px] sm:w-[320px] lg:w-[380px] h-auto transition-opacity duration-300 ${
          variant === 'login' ? 'opacity-[0.58] dark:opacity-[0.42]' : 'opacity-[0.38] dark:opacity-[0.32]'
        }`}
      >
        <path
          d="M342 18C294 46 254 88 228 144C212 178 198 206 168 232"
          className="stroke-[#D68A96]/48 dark:stroke-[#FDADB3]/25"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M278 68C246 58 214 70 198 94C230 100 260 90 278 68Z"
          className="fill-[#FDADB3]/42 dark:fill-[#FDADB3]/16"
        />
        <path
          d="M294 98C318 76 336 48 332 24C304 38 286 68 294 98Z"
          className="fill-[#D68A96]/22 dark:fill-[#FDADB3]/12"
        />
        <path
          d="M242 122C206 116 174 134 162 162C196 164 226 148 242 122Z"
          className="fill-[#FDADB3]/34 dark:fill-[#F9F2F4]/10"
        />
        <path
          d="M256 144C288 134 316 146 332 170C300 176 270 166 256 144Z"
          className="fill-[#D8B467]/22 dark:fill-[#D8B467]/12"
        />
        <path
          d="M204 186C174 184 148 202 140 226C170 224 192 208 204 186Z"
          className="fill-[#D68A96]/24 dark:fill-[#FDADB3]/12"
        />
      </svg>

      {/* Top-left subtle soft glow */}
      <svg
        viewBox="0 0 260 220"
        fill="none"
        className={`hidden sm:block absolute top-14 -left-12 w-[200px] lg:w-[260px] h-auto ${
          variant === 'login' ? 'opacity-[0.45] dark:opacity-[0.34]' : 'opacity-[0.28] dark:opacity-[0.24]'
        }`}
      >
        <circle
          cx="72"
          cy="78"
          r="58"
          className="fill-[#D8B467]/16 dark:fill-[#D8B467]/10"
        />
        <path
          d="M12 132C46 118 82 122 108 144C76 156 40 152 12 132Z"
          className="fill-[#D68A96]/22 dark:fill-[#FDADB3]/12"
        />
      </svg>

      {/* Bottom gentle rolling hills silhouette */}
      <svg
        viewBox="0 0 1440 260"
        preserveAspectRatio="none"
        fill="none"
        className={`absolute bottom-0 left-0 right-0 w-full h-[130px] sm:h-[180px] lg:h-[220px] ${
          variant === 'login' ? 'opacity-[0.78] dark:opacity-[0.68]' : 'opacity-[0.58] dark:opacity-[0.52]'
        }`}
      >
        <path
          d="M0 198C210 132 410 128 650 174C890 220 1150 142 1440 112V260H0V198Z"
          className="fill-[#FDADB3]/[0.24] dark:fill-[#FDADB3]/[0.08]"
        />
        <path
          d="M0 222C290 172 560 218 870 186C1120 160 1290 182 1440 206V260H0V222Z"
          className="fill-[#D68A96]/[0.14] dark:fill-[#342937]/[0.45]"
        />
      </svg>

      {/* Bottom-left delicate botanical sprig */}
      <svg
        viewBox="0 0 220 200"
        fill="none"
        className={`hidden md:block absolute bottom-0 left-0 w-[180px] lg:w-[220px] h-auto ${
          variant === 'login' ? 'opacity-[0.45] dark:opacity-[0.35]' : 'opacity-[0.3] dark:opacity-[0.26]'
        }`}
      >
        <path
          d="M18 196C42 152 72 118 112 96"
          className="stroke-[#D68A96]/48 dark:stroke-[#FDADB3]/25"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M52 152C32 130 34 102 52 86C68 106 68 134 52 152Z"
          className="fill-[#FDADB3]/38 dark:fill-[#FDADB3]/14"
        />
        <path
          d="M78 124C98 112 122 114 138 130C114 142 92 140 78 124Z"
          className="fill-[#D68A96]/22 dark:fill-[#F9F2F4]/10"
        />
      </svg>
    </div>
  );
};
