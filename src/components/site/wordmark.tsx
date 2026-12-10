export function Wordmark({ light = true }: { light?: boolean }) {
  return (
    <span className={`wide text-[19px] font-extrabold leading-none ${light ? "text-white" : "text-ink"}`}>
      CAREMO<span className="ml-1.5 font-semibold text-steel">MOTORS</span>
    </span>
  );
}
