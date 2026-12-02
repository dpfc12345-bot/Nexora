export interface EnvIssue {
  key: string;
  message: string;
}

export class EnvValidationError extends Error {
  readonly issues: readonly EnvIssue[];

  constructor(scope: string, issues: readonly EnvIssue[]) {
    const lines = issues.map((i) => `  - ${i.key}: ${i.message}`).join('\n');
    super(`[${scope}] 환경변수 검증 실패 (${issues.length}건)\n${lines}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}
