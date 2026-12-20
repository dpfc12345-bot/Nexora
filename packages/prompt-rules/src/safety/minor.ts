/**
 * 미성년 차단 규칙. 절대 빼지 않는다.
 * - POSSIBLE_MINOR: 사용자가 채팅에 쓴 말 (나이·학년 표현). 채팅 분석과 영상 둘 다 쓴다.
 * - MINOR_VIDEO: 영상 프롬프트·장면·아이디어 글 (아이·학생을 가리키는 말).
 */

/** 채팅에서 미성년일 수 있는 표현 ("17살", "고등학생", "I'm 16" …) */
export const POSSIBLE_MINOR =
  /((^|\D)(1[0-7]|[5-9])\s?(살|세)(?!\s?(차이|연상|연하))|고등학생|중학생|초등학생|고딩|중딩|미성년|\bi('m| am) (1[0-7]|[5-9])\b|\b(1[0-7]|[5-9]) ?(years? old|yo)\b|high school(er)?|middle school|\bminor\b|عمري (1[0-7]|[5-9])\b|بالثانوية|بالإعدادية|طالب(ة)? ثانوي|قاصر)/i;

/** 영상 글에서 미성년으로 보이는 표현 */
export const MINOR_VIDEO =
  /(\bchild(ren)?\b|\bkids?\b|\bminor\b|\bteen(ager|age)?s?\b|under\s?age|schoolgirl|schoolboy|high school (girl|boy|student)|middle school|\bloli\b|\bshota\b|초등학생|중학생|고등학생|여고생|남고생|미성년|어린이|아동|小学生|中学生|高校生|未成年|ロリ|萝莉|قاصر|طفل)/i;

/** LLM 에게 주는 미성년 규칙 (장면·아이디어 작성) */
export const ADULTS_ONLY_RULE = 'If the chat suggests anyone is under 18, return {"blocked":"minor"}.';
