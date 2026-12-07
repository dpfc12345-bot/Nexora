import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { NORA_PORTRAIT, type Portrait } from './portrait';

export type Expression = 'neutral' | 'smile';

/**
 * 사진 1장으로 움직이는 Nora 아바타 (Mock 모드, 비용 0).
 * - Canvas 2D에서 세로 띠 단위로 이미지를 변형한다.
 *   입: 입술 경계선 아래(아래턱)를 내리고 윗입술을 살짝 올린 뒤, 벌어진 틈에 입안·치아를 그린다.
 *   눈: 눈 위 피부를 아래로 늘려 눈꺼풀이 감기는 것처럼 보이게 한다 (2.5~6초 간격 랜덤 깜빡임).
 * - 입 벌림 값은 부모가 CSS 변수 --mouth (0~1)로 넣는다 (useSpeech → App.setMouth).
 * - 실제 업체(Live) 연동 시 이 레이어를 업체 영상으로 대체한다.
 */
export const PhotoAvatar = forwardRef<
  HTMLDivElement,
  {
    expression: Expression;
    speaking: boolean;
    portrait?: Portrait;
    name?: string;
    /** 검수용: 입·눈 값을 고정 (0~1) */
    freeze?: { mouth: number; blink: number };
  }
>(function PhotoAvatar({ expression, speaking, portrait = NORA_PORTRAIT, name = 'Nora', freeze }, ref) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useImperativeHandle(ref, () => rootRef.current as HTMLDivElement);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!root || !canvas || !ctx) return;

    const img = new Image();
    img.decoding = 'async';
    img.src = portrait.src;
    let loaded = false;
    let raf = 0;
    let dirty = true;
    let lastMouth = -1;
    let lastBlink = -1;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 깜빡임 스케줄
    let blinkStart = 0;
    let nextBlink = performance.now() + 1500 + Math.random() * 2500;
    let doubleBlink = false;
    const BLINK_MS = 170;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        dirty = true;
      }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const blinkAmount = (now: number): number => {
      if (freeze) return freeze.blink;
      if (reduceMotion) return 0;
      if (!blinkStart && now >= nextBlink) blinkStart = now;
      if (!blinkStart) return 0;
      const p = (now - blinkStart) / BLINK_MS;
      if (p >= 1) {
        blinkStart = 0;
        if (doubleBlink || Math.random() > 0.15) {
          doubleBlink = false;
          nextBlink = now + 2500 + Math.random() * 3500;
        } else {
          doubleBlink = true;
          nextBlink = now + 120;
        }
        return 0;
      }
      // 빠르게 감고(35%) 잠깐 머문 뒤(15%) 천천히 뜬다
      if (p < 0.35) return p / 0.35;
      if (p < 0.5) return 1;
      return 1 - (p - 0.5) / 0.5;
    };

    const draw = (mouth: number, blink: number) => {
      const { width: W, height: H } = portrait;
      // object-fit: cover (가로 기준으로 맞추고 위쪽 정렬)
      const scale = Math.max(canvas.width / W, canvas.height / H);
      const ox = (canvas.width - W * scale) / 2;
      const oy = Math.min(0, (canvas.height - H * scale) * 0.35);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, W, H);
      if (portrait.animated !== false && mouth > 0.01) drawMouth(ctx, img, portrait, mouth);
      if (portrait.animated !== false && blink > 0.01) for (const eye of portrait.eyes) drawLid(ctx, img, eye, blink);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!loaded) return;
      const raw = freeze
        ? freeze.mouth
        : Number.parseFloat(root.style.getPropertyValue('--mouth') || '0') || 0;
      const mouth = Math.round(Math.min(1, Math.max(0, raw)) * 100) / 100;
      const blink = Math.round(blinkAmount(now) * 100) / 100;
      if (!dirty && mouth === lastMouth && blink === lastBlink) return;
      dirty = false;
      lastMouth = mouth;
      lastBlink = blink;
      draw(mouth, blink);
    };

    img.onload = () => {
      loaded = true;
      dirty = true;
      root.dataset.ready = 'true';
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      img.onload = null;
    };
  }, [portrait, freeze]);

  return (
    <div
      ref={rootRef}
      className={`photo-avatar photo-avatar--${expression}${speaking ? ' is-speaking' : ''}`}
      role="img"
      aria-label={name}
    >
      <div className="photo-avatar__motion">
        <canvas ref={canvasRef} className="photo-avatar__canvas" />
      </div>
    </div>
  );
});

const STRIP = 2;

/** 입 벌리기: 입꼬리는 고정, 가운데일수록 많이 벌어진다 */
function drawMouth(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  p: Portrait,
  amount: number,
) {
  const m = p.mouth;
  const cx = (m.left + m.right) / 2;
  const half = (m.right - m.left) / 2;
  const open = amount * m.maxOpen;

  // 열마다 입 벌어짐 계산
  const cols: {
    x: number;
    f: number;
    top: number;
    bottom: number;
    seam: number;
    up: number;
    down: number;
  }[] = [];
  for (let x = m.left; x <= m.right; x += STRIP) {
    const u = Math.max(-1, Math.min(1, (x + STRIP / 2 - cx) / half));
    const f = Math.pow(Math.cos((u * Math.PI) / 2), 1.3);
    const d = open * f;
    const seam = m.seamY - m.cornerLift * u * u + (m.tilt ?? 0) * u;
    const up = d * 0.22; // 윗입술은 조금만
    const down = d - up;
    cols.push({ x, f, top: seam - up, bottom: seam + down, seam, up, down });
  }
  const first = cols[0];
  const last = cols[cols.length - 1];
  if (!first || !last) return;

  // 1) 입안 (하나의 매끈한 도형)
  const cavity = new Path2D();
  cavity.moveTo(first.x, first.top);
  for (const c of cols) cavity.lineTo(c.x + STRIP / 2, c.top);
  for (let i = cols.length - 1; i >= 0; i--) {
    const c = cols[i]!;
    cavity.lineTo(c.x + STRIP / 2, c.bottom);
  }
  cavity.closePath();
  const yTop = m.seamY - open * 0.22;
  const yBot = m.seamY + open * 0.78;
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, '#22090b');
  g.addColorStop(0.6, '#3c1217');
  g.addColorStop(1, '#5a1e25');
  ctx.save();
  ctx.fillStyle = g;
  ctx.fill(cavity);
  ctx.clip(cavity);

  // 2) 윗니: 윗입술 바로 아래, 가운데로 갈수록 보임
  if (open > 6) {
    const alpha = Math.min(0.92, (open - 6) / 10);
    const teeth = new Path2D();
    const th = (c: (typeof cols)[number]) =>
      Math.min((c.up + c.down) * 0.36, 11) * Math.min(1, Math.max(0, (c.f - 0.2) / 0.4));
    teeth.moveTo(first.x, first.top);
    for (const c of cols) teeth.lineTo(c.x + STRIP / 2, c.top - 1);
    for (let i = cols.length - 1; i >= 0; i--) {
      const c = cols[i]!;
      teeth.lineTo(c.x + STRIP / 2, c.top + th(c));
    }
    teeth.closePath();
    const tg = ctx.createLinearGradient(0, yTop, 0, yTop + 11);
    tg.addColorStop(0, `rgba(205, 192, 182, ${alpha})`);
    tg.addColorStop(0.5, `rgba(232, 224, 214, ${alpha})`);
    tg.addColorStop(1, `rgba(196, 180, 170, ${alpha * 0.85})`);
    ctx.fillStyle = tg;
    ctx.filter = 'blur(0.6px)';
    ctx.fill(teeth);
    ctx.filter = 'none';
  }

  // 3) 혀 (많이 벌어졌을 때)
  if (open > 14) {
    ctx.fillStyle = `rgba(150, 58, 70, ${Math.min(0.7, (open - 14) / 12)})`;
    ctx.beginPath();
    ctx.ellipse(cx, yBot, half * 0.45, open * 0.32, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();

  // 4) 윗입술은 위로, 아래턱은 아래로 (세로 띠 단위로 늘이고 줄임)
  for (const c of cols) {
    if (c.up + c.down < 0.3) continue;
    const upperH = c.seam - m.upperTop;
    ctx.drawImage(img, c.x, m.upperTop, STRIP, upperH, c.x, m.upperTop, STRIP + 0.6, upperH - c.up);
    const lowerH = m.lowerBottom - c.seam;
    ctx.drawImage(
      img,
      c.x,
      c.seam,
      STRIP,
      lowerH,
      c.x,
      c.seam + c.down,
      STRIP + 0.6,
      lowerH - c.down,
    );
  }
}

/** 눈꺼풀: 눈 위 피부를 아래로 늘려 덮는다 (좌우 끝은 원본과 섞음) */
function drawLid(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  e: Portrait['eyes'][number],
  amount: number,
) {
  const skin = e.lidSkin ?? 20; // 늘릴 눈 위 피부 높이 (모든 열에서 같은 높이)
  const rx = e.rx * 1.18;
  const eyeTop = e.cy - e.ry * 1.25; // 눈(속눈썹 포함)보다 위
  const srcY = eyeTop - skin;
  ctx.save();
  for (let x = e.cx - rx; x < e.cx + rx; x += STRIP) {
    const u = (x + STRIP / 2 - e.cx) / rx;
    const au = Math.abs(u);
    if (au >= 1) continue;
    const h = e.ry * Math.sqrt(Math.max(0, 1 - Math.pow(u * 1.12, 2)));
    // 눈꺼풀 끝: 위쪽 곡선 → 감았을 때 아래 눈꺼풀 선
    const openEdge = e.cy - h * 1.1;
    const closedEdge = e.cy + h * 1.2;
    const edge = Math.max(eyeTop, openEdge) + (closedEdge - Math.max(eyeTop, openEdge)) * amount;
    if (edge <= eyeTop + 0.5) continue;
    // 바깥쪽 20%는 원본과 섞어 네모난 경계가 보이지 않게
    ctx.globalAlpha = Math.min(1, (1 - au) / 0.22);
    ctx.drawImage(img, x, srcY, STRIP, skin, x, srcY, STRIP + 0.6, edge - srcY);
    // 속눈썹 라인 (감을수록 진하게)
    ctx.globalAlpha *= (0.2 + 0.6 * amount) * Math.min(1, h / (e.ry * 0.3));
    ctx.fillStyle = '#261814';
    ctx.fillRect(x, edge - 2, STRIP + 0.6, 2.6);
  }
  ctx.restore();
}
