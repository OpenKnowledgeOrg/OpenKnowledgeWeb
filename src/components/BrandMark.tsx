export function BrandMark({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="2 2 28 28" fill="none" aria-hidden="true">
      <path d="M22.8 8.8A10 10 0 1 0 22.8 23.2" stroke="#757baf" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="19.5" cy="16" r="4.2" fill="#aea96e" />
    </svg>
  );
}
