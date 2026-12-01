/** The mark: a speech bubble whose tail is a key's bit, holding a check. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M6 4h20a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H14l-6 5v-5H6a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="#0F1720" />
      <path d="m10.5 14.2 3.6 3.6 7.6-7.6" fill="none" stroke="#FFD23F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
