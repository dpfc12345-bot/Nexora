import type { CompanionMode } from '@nexora/shared';

/** 모드별 그라데이션 아바타 (이미지 에셋 없이) */
export function Avatar({
  name,
  mode,
  size = 40,
  online = false,
}: {
  name: string;
  mode: CompanionMode;
  size?: number;
  online?: boolean;
}) {
  return (
    <span
      className={`avatar avatar--${mode}`}
      style={{ inlineSize: size, blockSize: size, fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {name.trim().charAt(0).toUpperCase()}
      {online && <span className="avatar__dot" />}
    </span>
  );
}
