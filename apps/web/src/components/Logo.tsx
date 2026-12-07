export function LogoMark({ size = 36 }: { size?: number }) {
  return <span className="logo-mark" style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden>N</span>;
}
