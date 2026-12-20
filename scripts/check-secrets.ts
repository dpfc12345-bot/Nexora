/**
 * `pnpm check:secrets`           커밋될 수 있는 모든 파일 검사 (tracked + untracked, .gitignore 제외)
 * `pnpm check:secrets --staged`  스테이징된 파일만 검사 (pre-commit hook)
 *
 * 검사 항목
 *  1. 금지 파일: .env / .env.* (단 .env.example 허용), 인증서·키스토어·서비스 계정 파일
 *  2. 로컬 .env의 실제 비밀값 원문이 커밋 대상 파일에 들어갔는지 (가장 확실한 유출 탐지)
 *  3. 알려진 비밀값 패턴 (Private Key, Bearer 토큰, 클라우드/플랫폼 토큰, KEY=값 대입)
 *  4. .env.example 의 민감 키(KEY/SECRET/TOKEN/PASSWORD…)는 값이 비어 있어야 함
 *
 * 출력에는 파일 경로·줄 번호·키 이름만 표시하고, 비밀값은 절대 출력하지 않는다.
 * 의도된 예외는 해당 줄에 `secret-scan:allow` 주석을 단다.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { isSensitiveKey, parseDotenv } from '@nexora/env';

const staged = process.argv.includes('--staged');
const MAX_BYTES = 1024 * 1024;

interface Finding {
  file: string;
  line?: number;
  rule: string;
}
const findings: Finding[] = [];

function git(args: string[]): string[] {
  return execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean);
}

const files = staged
  ? git(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
  : git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']);

// ── 1. 금지 파일 ─────────────────────────────
const FORBIDDEN_FILE = [
  {
    re: /^\.env(\..+)?$/,
    except: /\.example$/,
    rule: '.env 파일은 커밋 금지 (.env.example만 허용)',
  },
  { re: /\.(pem|key|p8|p12|pfx|jks|mobileprovision)$/i, rule: '인증서/키 파일 커밋 금지' },
  { re: /\.keystore$/i, except: /^debug\.keystore$/, rule: '키스토어 커밋 금지' },
  {
    re: /^(service-account.*\.json|google-services\.json|GoogleService-Info\.plist)$/i,
    rule: '서비스 계정/플랫폼 자격증명 파일 커밋 금지',
  },
];
for (const file of files) {
  const name = basename(file);
  for (const f of FORBIDDEN_FILE) {
    if (f.re.test(name) && !(f.except && f.except.test(name)))
      findings.push({ file, rule: f.rule });
  }
}

// ── 2. 로컬 .env 의 실제 비밀값 수집 (값은 메모리에서만 사용) ──
const ENV_DIRS = [
  '.',
  'infra',
  ...['apps', 'artifacts', 'packages'].flatMap((d) =>
    existsSync(d) ? readdirSync(d).map((n) => join(d, n)) : [],
  ),
];

/** 커밋되는 .env.example 의 값 = 이미 공개된 기본값 (예: docker 로컬 DB URL) */
const publicExampleValues = new Set<string>();
for (const dir of ENV_DIRS) {
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir).filter((n) => /^\.env(\..+)?\.example$/.test(n))) {
    for (const v of Object.values(parseDotenv(readFileSync(join(dir, name), 'utf8')))) {
      if (v) publicExampleValues.add(v);
    }
  }
}

const localSecrets: { key: string; source: string; value: string }[] = [];
function collectLocalEnv(dir: string) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (!/^\.env(\..+)?$/.test(name) || name.endsWith('.example')) continue;
    const path = join(dir, name);
    for (const [key, value] of Object.entries(parseDotenv(readFileSync(path, 'utf8')))) {
      // .env.example 과 같은 값은 공개 기본값이므로 비밀값 대조에서 제외
      if (publicExampleValues.has(value)) continue;
      const pw = /^[a-z][a-z0-9+.-]*:\/\/[^:/@\s]+:([^@\s]+)@/i.exec(value)?.[1];
      if ((isSensitiveKey(key) || pw) && value.length >= 8) {
        localSecrets.push({ key, source: path, value });
      }
      if (pw && pw.length >= 8) {
        localSecrets.push({ key: `${key}(password)`, source: path, value: pw });
      }
    }
  }
}
for (const dir of ENV_DIRS) collectLocalEnv(dir);

/** localhost 를 가리키는 접속 URL (로컬 개발 기본값으로 허용) */
const isLocalhostUrl = (v: string) =>
  /^[a-z][a-z0-9+.-]*:\/\/[^:/@\s]+:[^@\s]+@(localhost|127\.0\.0\.1)([:/?]|$)/i.test(v);

// ── 3. 패턴 ─────────────────────────────────
const PATTERNS: { re: RegExp; rule: string }[] = [
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, rule: 'Private Key' },
  { re: /\bAKIA[0-9A-Z]{16}\b/, rule: 'AWS Access Key' },
  { re: /\bsk-[A-Za-z0-9_-]{20,}/, rule: 'sk- 형식 API Key' },
  { re: /\bgh[pousr]_[A-Za-z0-9]{30,}/, rule: 'GitHub Token' },
  { re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/, rule: 'Slack Token' },
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/, rule: 'Google API Key' },
  { re: /\bBearer\s+(?!\[REDACTED\]|\$\{)[A-Za-z0-9._~+/=-]{20,}/, rule: 'Bearer 토큰 원문' },
  {
    // env/쉘 스타일 대입(KEY=값)만 검사. TS 객체 속성(KEY: z.string())은 제외.
    re: /^\s*(?:export\s+)?[A-Z0-9_]*(?:SECRET|API_KEY|(?:^|_)TOKEN(?:_|(?==))|PASSWORD)[A-Z0-9_]*\s*=\s*['"]?(?!\$\{|<|\*{3})[^\s'"#]{8,}/,
    rule: '비밀값으로 보이는 KEY=값 대입',
  },
];

const isText = (buf: Buffer) => !buf.subarray(0, 8000).includes(0);

for (const file of files) {
  if (!existsSync(file) || statSync(file).size > MAX_BYTES) continue;
  const buf = readFileSync(file);
  if (!isText(buf)) continue;
  const text = buf.toString('utf8');
  const lines = text.split(/\r?\n/);
  const isExample =
    /\.env(\..+)?\.example$/.test(basename(file)) || basename(file) === '.env.example';
  const isLockfile = basename(file) === 'pnpm-lock.yaml';

  for (const s of localSecrets) {
    const idx = lines.findIndex((l) => l.includes(s.value));
    if (idx !== -1) {
      findings.push({ file, line: idx + 1, rule: `로컬 ${s.source}의 ${s.key} 실제 값이 포함됨` });
    }
  }
  if (isLockfile) continue;

  lines.forEach((line, i) => {
    if (line.includes('secret-scan:allow')) return;
    for (const p of PATTERNS) {
      // .env.example 은 아래 4번 규칙으로 따로 검사
      if (isExample && p.rule.startsWith('비밀값으로 보이는 KEY=값')) continue;
      if (p.re.test(line)) findings.push({ file, line: i + 1, rule: p.rule });
    }
  });

  // ── 4. .env.example 의 민감 키는 비워 둔다 ──
  if (isExample) {
    lines.forEach((line, i) => {
      if (line.includes('secret-scan:allow')) return;
      const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
      if (!m) return;
      const [, key, raw] = m as unknown as [string, string, string];
      const value = raw
        .replace(/\s+#.*$/, '')
        .replace(/^(['"])(.*)\1$/, '$2')
        .trim();
      // 민감 키는 비워 둔다. 단 localhost 를 가리키는 로컬 개발용 접속 URL은 허용.
      if (isSensitiveKey(key) && value && !isLocalhostUrl(value)) {
        findings.push({
          file,
          line: i + 1,
          rule: `${key}: .env.example의 민감 키는 값을 비워 두세요`,
        });
      }
      const url = /^[a-z][a-z0-9+.-]*:\/\/[^:/@\s]+:[^@\s]+@([^:/?\s]+)/i.exec(value);
      if (url && !/^(localhost|127\.0\.0\.1)$/.test(url[1]!)) {
        findings.push({
          file,
          line: i + 1,
          rule: `${key}: 로컬이 아닌 호스트의 접속 정보(비밀번호 포함 URL)`,
        });
      }
    });
  }
}

if (findings.length) {
  console.error(`\n✖ 비밀값 검사 실패 (${findings.length}건) — 값은 표시하지 않습니다.\n`);
  for (const f of findings) console.error(`  ${f.file}${f.line ? `:${f.line}` : ''}  ${f.rule}`);
  console.error(
    '\n  → 파일을 스테이징에서 제외하거나(.gitignore), 값을 환경변수로 옮기세요.' +
      '\n  → 이미 커밋/푸시했다면 해당 키를 즉시 폐기·재발급하세요 (기록에서 지워도 유출로 간주).\n',
  );
  process.exit(1);
}
console.log(
  `✔ 비밀값 검사 통과 (${files.length}개 파일${staged ? ', staged' : ''}, 로컬 비밀값 ${localSecrets.length}개 대조)`,
);
