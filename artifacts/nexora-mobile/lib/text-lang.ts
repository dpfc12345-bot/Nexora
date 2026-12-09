/**
 * 메시지 글자에 맞는 lang 값.
 * 웹 브라우저는 lang 으로 한자 글꼴을 고른다. 앱 언어가 한국어인데 중국어 답장이 오면
 * 한국어 글꼴과 대체 글꼴이 섞여 글자 모양이 들쭉날쭉해지므로, 말풍선마다 lang 을 붙인다.
 * - 가나가 있으면 일본어, 한글이 있으면 한국어, 한자만 있으면 중국어(간체)
 */
const KANA = /[぀-ヿㇰ-ㇿ]/;
const HANGUL = /[가-힯ᄀ-ᇿ㄰-㆏]/;
const HAN = /[㐀-鿿豈-﫿]/;

export function textLang(text: string | undefined): string | undefined {
  if (!text) return undefined;
  if (KANA.test(text)) return 'ja';
  if (HANGUL.test(text)) return 'ko';
  if (HAN.test(text)) return 'zh-CN';
  return undefined;
}

/** <Text {...langProps(text)}> — react-native-web 은 lang 을 HTML 속성으로 넘긴다 (네이티브는 무시). */
export function langProps(text: string | undefined): Record<string, string> {
  const lang = textLang(text);
  return lang ? { lang } : {};
}
