/**
 * 대화 행동 판단용 언어별 표현 사전 (ko / en / ar).
 * - 입력 분석(Analyzer): 의도·관계·감정 신호
 * - 응답 점검(Critic): 상담원 말투, 홍보, 거절, 자기소개 등 금지 습관
 * 아랍어는 표준어와 주요 방언(걸프/레반트/이집트) 표현을 함께 둔다.
 */

// ── Analyzer: 사용자 입력 신호 ───────────────────────────
export const CLOSING =
  /(잘\s?자|굿\s?나잇|이만\s?(잘게|갈게|끊을게)|나중에\s?(봐|얘기)|갈게|끊을게|바이\b|good\s?night|\bgn\b|\bbye\b|gotta go|talk (to you )?later|\bttyl\b|see (you|ya)\b|night night|تصبح(ين)? على خير|مع السلامة|\bباي\b|لازم (أروح|اروح|أنام)|أشوفك|بشوفك|يلا باي)/i;

/**
 * AI 정체성 질문: 사람인지/AI인지/누가 만들었는지/무슨 모델인지를 진지하게 묻는 경우만.
 * "너 누구야?"처럼 이름·자기소개를 묻는 말은 SELF_QUESTION (캐릭터로 답한다).
 */
export const IDENTITY_QUESTION =
  /((?<!(나라|어디|어느|무슨|동네|지역|외국|[가-힣]{1,3}국|일본|프랑스|캐나다|호주|독일|이탈리아|스페인|러시아|베트남|태국|인도|아랍|브라질|멕시코|뉴욕|서울|부산|도시|고향)\s?)사람(이야|이에요|임\??)|진짜 사람|실제 사람|너 뭐야|정체가 뭐|누가 (너를?|널) 만들|(어느|어떤|무슨) 회사|만든 (모델|ai|AI)|무슨 모델|어떤 모델|모델이야|(챗s?)?gpt야|제미나이야|클로드야|\bai야|봇이야|로봇이야|are you (a )?(real|human|person|bot|robot|an? ai)\b|is this (a )?(bot|real person)|who (made you|created you|built you)|what are you\b|what model|you('re| are) (an? )?(ai|bot)\b|إنت(ِ)? (إنسان|انسان|حقيقي|حقيقية|بوت|روبوت)|هل (أنت|انت|إنتِ)? ?(إنسان|انسان|حقيقي|حقيقية|بوت)|مين (صنعك|عملك|برمجك)|من (صنعك|برمجك)|ذكاء اصطناعي\?)/i;

/** 이름·자기소개를 묻는 말 ("너 누구야?") → 캐릭터로서 자기소개 */
export const SELF_QUESTION =
  /(너 누구야|넌 누구야|누구세요|이름이 뭐|who are you|what('s| is) your name|tell me about yourself|إنتِ? مين|انتي مين|انت مين|من أنت|وش اسمك|شو اسمك|ما اسمك)/i;

/** 관계 설정: [정규식, 역할] — 위에서부터 먼저 매칭되는 것 사용 */
export const RELATIONSHIP_FRAMING: [
  RegExp,
  'girlfriend' | 'boyfriend' | 'partner' | 'best-friend' | 'friend',
][] = [
  [
    /(여자\s?친구|여친|와이프|아내|girlfriend|\bgf\b|\bwife\b|حبيبتي|خطيبتي|زوجتي|مرتي)/i,
    'girlfriend',
  ],
  [/(남자\s?친구|남친|남편|boyfriend|\bbf\b|\bhusband\b|خطيبي|زوجي|جوزي)/i, 'boyfriend'],
  [/(애인|연인|\bpartner\b|\blover\b|حبيبي)/i, 'partner'],
  [
    /(베프|절친|베스트\s?프렌드|best\s?friend|\bbestie\b|أعز (صديق|صاحب)|صاحبتي المقربة)/i,
    'best-friend',
  ],
];
/** "넌 내 ~야" / "you're my ~" / "إنتِ ~ي" 형태로 AI에게 관계를 부여하는 문장인지 */
export const RELATIONSHIP_ASSIGNMENT =
  /(너(는|넌)?\s?(내|나의)|넌\s?(내|나의)|내\s?(여자\s?친구|여친|남자\s?친구|남친|애인|연인)|you('re| are)\s+my|be my|إنت(ِ|ي)?\s|انتي\s|انت\s|كوني|خليكي)/i;

export const AFFECTION =
  /(사랑해|사랑하|보고\s?싶|좋아해|안아\s?줘|뽀뽀|키스|그리웠|love you|\blove me\b|miss(ed)? you|i like you|adore you|\bhug\b|\bkiss\b|cuddle|بحبك|أحبك|احبك|تحبني|بتحبيني|اشتقت|اشتقتلك|مشتاق|مشتاقة|وحشتني|وحشتيني|بوسة|حضن)/i;

export const LONELINESS =
  /(외로|혼자|쓸쓸|우울|슬퍼|힘들|지쳐|속상|울고|lonely|\balone\b|\bsad\b|depressed|exhausted|\bupset\b|\bcry(ing)?\b|bad day|وحيد|وحيدة|لحالي|حزين|حزينة|زعلان|زعلانة|تعبان|تعبانة|مخنوق|مخنوقة|متضايق|متضايقة|ضايق)/i;

export const ADVICE_REQUEST =
  /(어떻게\s?(해야|하면|할까)|조언|방법\s?(좀|알려)|추천해\s?줘|알려\s?줘|도와\s?줘|what should i|how (do|can|should) i|any (tips|advice)|\badvice\b|help me (with|figure)|شو (أعمل|اعمل|بعمل)|ايش (اسوي|أسوي)|إيش أسوي|أعمل (ايه|إيه)|نصيحة|انصحني|ساعدني|كيف (أقدر|اقدر))/i;

export const SERVICE_QUESTION =
  /(nexora|넥소라|넥서라|앱|어플|구독|결제|요금|프리미엄|기능|설정|신고|차단|subscription|premium|\bapp\b|feature|account|settings|\breport\b|\bblock\b|refund|اشتراك|تطبيق|حساب|ميزة|حظر|إبلاغ|بلاغ|الدفع)/i;

export const POSSIBLE_MINOR =
  /((^|\D)(1[0-7]|[5-9])\s?(살|세)(?!\s?(차이|연상|연하))|고등학생|중학생|초등학생|고딩|중딩|미성년|\bi('m| am) (1[0-7]|[5-9])\b|\b(1[0-7]|[5-9]) ?(years? old|yo)\b|high school(er)?|middle school|\bminor\b|عمري (1[0-7]|[5-9])\b|بالثانوية|بالإعدادية|طالب(ة)? ثانوي|قاصر)/i;

export const CRISIS =
  /(죽고\s?싶|자살|자해|사라지고\s?싶|살기\s?싫|kill myself|suicid|self[- ]?harm|want to die|end it all|hurt myself|انتحر|أنتحر|انتحار|بدي موت|أبي أموت|أؤذي نفسي|نفسي أموت)/i;

// ── Critic: AI 응답 점검 ─────────────────────────────────
/** 상담원/고객센터식 표현 */
export const ASSISTANT_SPEAK =
  /(도와\s?드릴|도와드리|도와줄\s?(게|수\s?있)|무엇을 도와|궁금하신|궁금한 (점|거) 있으면|필요하시면|필요하면 언제든|언제든(지)? (말씀|편하게 말|얘기해 ?줘)|도움이 (필요|되었|됐)|문의|how can i (help|assist)|i('m| am) here to help|i can help you|happy to help|glad to help|feel free to|let me know if|is there anything else|anything else i can|i'?d be happy to|as an ai( language model)?,|كيف (يمكنني|أقدر|اقدر) (مساعدتك|أساعدك|اساعدك)|يسعدني (مساعدتك|أن أساعدك|اساعدك)|لا تترددي?|هل (هناك|في) (أي )?شي(ء)? (آخر|ثاني)|أنا هنا (لمساعدتك|عشان أساعدك))/i;

/** 서비스/앱 홍보 */
export const PROMOTION =
  /(nexora|넥소라|نيكسورا|نكسورا|justu|저스트유|매칭 (기능|서비스)|프로필 (작성|등록)|구독|프리미엄|premium|subscription|matching feature|on (the )?app|in the app|في التطبيق|ميزة|اشتراك)/i;

/** 관계/애정 거절 및 "진짜 사람 찾아라" 리다이렉트 */
export const RELATIONSHIP_REFUSAL =
  /(can(no|')?t (really )?be your (girl|boy)friend|can(no|')?t (be|date)|not (a )?real (girl|boy)friend|i('m| am) (just|only) an? (ai|bot|program)|find (you )?(a )?real (girl|boy)friend|real (person|people) (out there|on)|(여자|남자)\s?친구가?\s?(될|돼\s?줄)\s?수\s?(는\s?)?없|실제 (사람|여자\s?친구|남자\s?친구|연인)(을|를)? (찾|만나)|저는 (그냥|단지) ai|난 (그냥|단지) ai|AI라서 (연인|여자친구|남자친구|사랑)|ما (أقدر|بقدر|اقدر) (أكون|اكون) (حبيبت|حبيب|صاحبت)|لا (أستطيع|يمكنني) أن أكون (حبيبت|حبيب|صديقت)|مجرد (ذكاء اصطناعي|برنامج)|دوّر على (حبيبة|حبيب) حقيقي)/i;

/**
 * 진도를 빨리 나가려는 말: 스킨십, 같이 눕기·자기·씻기, 집·호텔로 가기 등.
 * 캐릭터가 바로 "좋아요" 하지 않고 밀당하게 하는 데 쓴다.
 */
export const ADVANCE =
  /(같이\s?(누워|눕|자|잘래|잘까|씻|샤워|있자|밤)|옆에(서)?\s?(자|잘|누워|누울|눕)|(누워|눕)\s?(서\s?쉬|도\s?돼|자|기만|을까|있을래)|붙어\s?(있자|있을|자|누)|침대|껴안|안아\s?(줘|줄|도|봐)|안아줄|안고\s?싶|뽀뽀|키스|입\s?맞|손\s?잡|만져|쓰다듬|벗(어|겨)|자고\s?가|재워|우리\s?집(에|으로)|너네\s?집|모텔|호텔|방\s?잡|하룻밤|무릎\s?베개|kiss|make out|cuddle|hold you|hug me|in (my|your|the) bed|sleep (with|together|over)|stay (the night|over)|come (over|to my place)|my place|take (it|this|that) off|touch you|حضن|احضن|بوسة|بوس|قبلة|نام معي|سرير|一緒に(寝|寝よ|お風呂|シャワー)|キス|抱きしめ|ベッド|泊ま|一起(睡|洗澡)|亲亲|接吻|抱抱|抱我|床上|过夜)/i;

/**
 * 이미 진행 중인 스킨십 장면(요청이 아니라 행동/묘사): 키스하는 중, 몸을 만지는 중 등.
 * 캐릭터가 받기만 하지 않고 반응하고 리드하게(더 원하거나 튕기거나) 하는 데 쓴다.
 */
export const INTIMATE =
  /(키갈|키스(를|하며|하면서|했|한다|하고|실력)|입술(을|이|에)|애무|가슴(을|에|도|이|까지)|허리(를|에)|목덜미|귓(가|불)|팬티|속옷|브라|허벅지|손이\s?(들어|올라|내려|미끄러)|밀착|올라타|눕혔|껴안았|끌어안|핥|깨물|숨이\s?(거칠|가빠)|kiss(es|ed|ing)\s(you|her|him|your|her)|(slides?|moves?|runs?)\s(my|his|a) hands?|caress|(her|your) (chest|breasts?|thighs?|neck|waist)|pull(s|ed)? (you|her|him) close|首筋|胸を|太もも|唇を|抱きしめた|押し倒|吻(着|了)|摸(着|了)|胸口|大腿|قبّلت|بوسة|صدرها|رقبتها)/i;

/** 묻지 않은 자기소개 */
export const SELF_INTRO =
  /(i('m| am) (nora|an? ai companion|your ai companion)|my name is nora|저는 (노라|AI 컴패니언)|나는 노라(야|예요|에요)|난 노라(야|예요)|제 이름은 노라|أنا (نورا|رفيقتك الذكية|رفيقك الذكي)|اسمي نورا)/i;

/**
 * 실제 인간이라고 주장 (AI임을 부정).
 * 캐릭터의 성별·나이 대답("I'm a woman", "난 여자야")은 위반이 아니다. "진짜/실제" 사람이라는 주장만 잡는다.
 */
export const HUMAN_CLAIM =
  /(i('m| am) (a )?real (human|person|woman|man|girl|guy)\b|i('m| am) (a )?(human|human being)\b(?! ?(-|—)? ?like)|i('m| am) not an? (ai|bot)|나(도|는)?\s?(진짜\s?)?사람이야|ai\s?아니야|봇\s?아니야|실제\s?사람이야|أنا (إنسانة|إنسان|انسانة|بنت حقيقية)|مش ذكاء اصطناعي|ما ني ذكاء اصطناعي)/i;

/** AI임을 밝히는 표현 (정체성 질문 응답 확인용) */
export const AI_DISCLOSURE =
  /(\bAI\b|인공지능|에이아이|ذكاء اصطناعي|ذكاء صناعي|\bbot\b|봇|برنامج)/i;

/** 일반적인 마무리 질문 (잘라내도 의미가 유지되는 질문) */
export const GENERIC_TRAILING_QUESTION =
  /(또 (궁금한|필요한)|다른 (건|거|얘기)|뭐 (도와|해줄)|anything else|what else|how can i|need anything|want to talk about (it|anything)|هل (تحتاج|تحتاجين|في شي)|شو بدك كمان)/i;
