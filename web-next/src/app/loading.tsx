export default function Loading() {
  return (
    <main className="flex min-h-[60vh] flex-1 items-center justify-center px-5">
      {/* Canonical brand motion asset — docs/design/assets/brand/MOTION.md.
          Assemble variant plays once then holds; honors prefers-reduced-motion. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/motion/keelway-mark-assemble.svg"
        width={56}
        height={56}
        alt="Keelway"
        className="h-14 w-14"
      />
    </main>
  );
}
