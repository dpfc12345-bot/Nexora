import type { CreatorRevenueChannel } from '@/constants/creator-policy';

export type CreatorCopy = {
  back: string; eyebrow: string; title: string; draftTitle: string; draftBody: string;
  ratesTitle: string; ratesNote: string; channel: Record<CreatorRevenueChannel, string>; channelHint: Record<CreatorRevenueChannel, string>;
  calcTitle: string; calcNote: string; amountLabel: string; exampleTag: string; amountError: string;
  creatorShare: string; platformShare: string; exampleOnly: string;
  grantTitle: string; perMonth: string; months: (n: number) => string; total: string; grantBody: string;
  basisTitle: string; basis: string[]; pendingTitle: string; pending: string[]; noData: string;
};

export const CREATOR_COPY: Record<'en' | 'ar', CreatorCopy> = {
  en: {
    back: 'Back to Account', eyebrow: 'Creator Center', title: 'Proposed creator terms',
    draftTitle: 'Draft proposal',
    draftBody: 'Monetization and cash payouts are not active. Nothing here is an offer or a guarantee of payment, and the examples below are not earnings.',
    ratesTitle: 'Proposed creator share',
    ratesNote: 'Percentages apply to eligible net receipts, not to what a person spends in the app.',
    channel: { chat: 'Paid chat', content: 'Digital content', tips: 'Tips' },
    channelHint: { chat: 'Paid conversations with a creator’s character', content: 'Digital items a creator makes', tips: 'Direct support from fans' },
    calcTitle: 'Try an example', calcNote: 'A local calculation on this device. It is not your account data.',
    amountLabel: 'Example net receipts (USD)', exampleTag: 'Example',
    amountError: 'Enter a USD amount from 0 to 1,000,000 with up to 2 decimal places.',
    creatorShare: 'Creator share', platformShare: 'Platform share',
    exampleOnly: 'Illustration only. Not a balance or earnings.',
    grantTitle: 'Selected creator support',
    perMonth: 'per month', months: (n) => `for ${n} months`, total: 'total if selected',
    grantBody: 'Invitation only. Available only if a creator is selected, the budget is funded and a separate agreement is signed. Not guaranteed to every creator.',
    basisTitle: 'How the example works',
    basis: [
      'Net receipts (draft definition): actual payments minus taxes, refunds and payment or app store fees.',
      'Model costs are not a separate deduction under this proposal.',
      'Amounts are in whole cents. The creator share is rounded to the nearest cent (half cents up); the platform receives the remainder.',
      'Store and payment fees vary, so no fee estimate is shown.',
    ],
    pendingTitle: 'Still to be settled before launch',
    pending: ['Creator ownership and attribution of characters', 'Payment and payout provider', 'Identity and tax checks', 'Supported countries', 'Refund and dispute rules', 'Final terms and funding'],
    noData: 'Creating characters is not available in this app yet. No banking or personal information is collected here.',
  },
  ar: {
    back: 'العودة إلى الحساب', eyebrow: 'مركز المبدعين', title: 'الشروط المقترحة للمبدعين',
    draftTitle: 'مسودة مقترحة',
    draftBody: 'تحقيق الدخل والمدفوعات النقدية غير مفعّلة. لا شيء هنا يُعد عرضًا أو ضمانًا للدفع، والأمثلة أدناه ليست أرباحًا.',
    ratesTitle: 'حصة المبدع المقترحة',
    ratesNote: 'تُطبَّق النسب على صافي الإيرادات المؤهلة، وليس على ما ينفقه المستخدم في التطبيق.',
    channel: { chat: 'المحادثة المدفوعة', content: 'المحتوى الرقمي', tips: 'الإكراميات' },
    channelHint: { chat: 'محادثات مدفوعة مع شخصية المبدع', content: 'عناصر رقمية يصنعها المبدع', tips: 'دعم مباشر من المعجبين' },
    calcTitle: 'جرّب مثالًا', calcNote: 'حساب محلي على هذا الجهاز، وليس بيانات حسابك.',
    amountLabel: 'صافي إيرادات افتراضي (دولار أمريكي)', exampleTag: 'مثال',
    amountError: 'أدخل مبلغًا بالدولار من 0 إلى 1,000,000 بحد أقصى منزلتين عشريتين.',
    creatorShare: 'حصة المبدع', platformShare: 'حصة المنصة',
    exampleOnly: 'للتوضيح فقط. ليس رصيدًا ولا أرباحًا.',
    grantTitle: 'دعم المبدعين المختارين',
    perMonth: 'شهريًا', months: (n) => `لمدة ${n} أشهر`, total: 'إجمالي في حال الاختيار',
    grantBody: 'بالدعوة فقط. يتوفر فقط إذا اختير المبدع وتوفرت الميزانية ووُقّعت اتفاقية منفصلة. غير مضمون لكل مبدع.',
    basisTitle: 'كيف يعمل المثال',
    basis: [
      'صافي الإيرادات (تعريف مبدئي): المدفوعات الفعلية ناقص الضرائب والمبالغ المستردة ورسوم الدفع أو المتجر.',
      'تكاليف النموذج ليست خصمًا منفصلًا في هذا المقترح.',
      'المبالغ بالسنت الكامل. تُقرَّب حصة المبدع إلى أقرب سنت (نصف السنت يُقرَّب للأعلى)، وتحصل المنصة على الباقي.',
      'رسوم المتاجر والدفع تختلف، لذلك لا نعرض تقديرًا لها.',
    ],
    pendingTitle: 'ما زال يلزم حسمه قبل الإطلاق',
    pending: ['ملكية الشخصيات ونسبتها إلى المبدع', 'مزوّد الدفع والتحويل', 'التحقق من الهوية والضرائب', 'الدول المدعومة', 'قواعد الاسترداد والنزاعات', 'الشروط النهائية والتمويل'],
    noData: 'إنشاء الشخصيات غير متاح في هذا التطبيق بعد. لا نجمع هنا أي معلومات مصرفية أو شخصية.',
  },
};
