import type { TranslationShape } from '../types';

export const ar: TranslationShape = {
  common: {
    appName: 'NEXORA',
    ok: 'حسنًا',
    cancel: 'إلغاء',
    retry: 'حاول مرة أخرى',
    language: 'اللغة',
  },
  settings: {
    language: 'اللغة',
    languageRestartNotice: 'سيتم إعادة تشغيل التطبيق لتطبيق تغيير اللغة.',
  },
  qaChat: {
    title: 'اختبار المحادثة بالذكاء الاصطناعي',
    subtitle: 'لاختبار الجودة الداخلي فقط. تُرسل الرسائل إلى ذكاء NEXORA عبر خادم الواجهة البرمجية.',
    placeholder: 'اكتب رسالة…',
    send: 'إرسال',
    stop: 'إيقاف',
    clear: 'مسح',
    streaming: 'بث مباشر',
    you: 'أنت',
    assistant: 'ذكاء NEXORA',
    empty: 'أرسل رسالة لبدء الاختبار.',
    thinking: 'جارٍ التفكير…',
    errorPrefix: 'خطأ',
    meta: '{{model}} · {{latency}} مللي ثانية',
  },
};
