import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 16, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...rest,
  };
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.2 13.2L17 17" />
    </svg>
  );
}

export function IconLayers(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 3.2L17.2 7 10 10.8 2.8 7 10 3.2Z" />
      <path d="M3.2 10.4L10 14l6.8-3.6" />
      <path d="M3.2 13.6L10 17.2l6.8-3.6" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7.5 4.5L13 10l-5.5 5.5" />
    </svg>
  );
}

export function IconChevronLeft(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12.5 4.5L7 10l5.5 5.5" />
    </svg>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.5 7.5L10 13l5.5-5.5" />
    </svg>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 3v9.5M6.2 9.2L10 13l3.8-3.8" />
      <path d="M3.5 16.5h13" />
    </svg>
  );
}

export function IconChart(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 16.5V3.5" />
      <path d="M6.5 16.5v-5M10.5 16.5V7.5M14.5 16.5V4.5" />
    </svg>
  );
}

export function IconMountain(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.2 16L7.6 6.4l2.7 4.8 2-3.4L17.8 16H2.2Z" />
    </svg>
  );
}

export function IconPin(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 17.5s5.4-4.6 5.4-9A5.4 5.4 0 0 0 4.6 8.5c0 4.4 5.4 9 5.4 9Z" />
      <circle cx="10" cy="8.5" r="1.8" />
    </svg>
  );
}

export function IconExternal(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M11 4h5v5M16 4l-7 7" />
      <path d="M8.5 5.5H5A1.5 1.5 0 0 0 3.5 7v8A1.5 1.5 0 0 0 5 16.5h8a1.5 1.5 0 0 0 1.5-1.5v-3.5" />
    </svg>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="10" cy="10" r="7.2" />
      <path d="M10 9.2v5" />
      <circle cx="10" cy="6.4" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 10h12.5M11 5l5 5-5 5" />
    </svg>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6.5 4.2v11.6L16 10 6.5 4.2Z" fill="currentColor" />
    </svg>
  );
}

export function IconPause(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 4.5v11M13 4.5v11" strokeWidth="2" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10Z" />
      <circle cx="10" cy="10" r="2.1" />
    </svg>
  );
}

export function LogoMark({ size = 26, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden {...rest}>
      <circle cx="16" cy="16" r="15" fill="var(--ui-ink)" />
      <path d="M5.5 22.5L12.2 11l3.6 6.2 2.4-3.9 7 9.2H5.5Z" fill="var(--ui-paper)" opacity="0.94" />
      <path d="M8.5 24.5c4.2-1.8 6.2-4.2 8.5-7.2 1.6-2.1 3.6-3.4 6.4-4.2" stroke="var(--ui-accent)" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="0.5 3.2" />
    </svg>
  );
}
