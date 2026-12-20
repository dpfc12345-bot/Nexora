import { z } from 'zod';

/** 세계관 ID: 기본 4개 외에 어드민에서 새로 만들 수 있다 (소문자·숫자·하이픈). */
export const characterWorldIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
export type CharacterWorldId = z.infer<typeof characterWorldIdSchema>;
/** 기본으로 앱에 포함된 세계관 (표지 이미지가 앱 안에 있다) */
export const BUILT_IN_WORLD_IDS = ['neon-harbor', 'evergreen-hollow', 'astra-frontier', 'crownfall-city'] as const;

type WorldCopy = { name: string; genre: string; tagline: string; setting: string; premise: string; rules: string[] };
export type CharacterWorld = WorldCopy & {
  id: CharacterWorldId; ar: WorldCopy; ko?: WorldCopy; ja?: WorldCopy; zh?: WorldCopy;
  /** 어드민에서 올린 표지 이미지 (없으면 앱에 포함된 표지) */
  imageUrl?: string;
};

const line = (max: number) => z.string().trim().min(1).max(max);
export const worldCopySchema = z.object({
  name: line(80), genre: line(80), tagline: line(200), setting: line(1000), premise: line(2000),
  rules: z.array(line(300)).max(10),
});
/** 어드민 편집·앱 전달용 세계관 스키마 */
export const characterWorldSchema = worldCopySchema.extend({
  id: characterWorldIdSchema,
  ar: worldCopySchema, ko: worldCopySchema.optional(), ja: worldCopySchema.optional(), zh: worldCopySchema.optional(),
  imageUrl: z.string().max(500).optional(),
});

/** 앱 언어에 맞는 세계관 문구 (en / ar / ko / ja / zh, 번역이 없으면 영어) */
export function worldCopy(world: CharacterWorld, locale: string): WorldCopy {
  if (locale === 'ar') return world.ar;
  if (locale === 'ko' && world.ko) return world.ko;
  if (locale === 'ja' && world.ja) return world.ja;
  if (locale === 'zh' && world.zh) return world.zh;
  return world;
}

/** Original, authored fiction. Settings are not claims about live AI capabilities. */
export const characterWorlds: CharacterWorld[] = [
  {
    id: 'neon-harbor', name: 'Neon Harbor', genre: 'Cyberpunk mystery',
    tagline: 'Every light in the harbor hides a story.',
    setting: 'A near-future Pacific coast city of elevated trains, rain-lit cafés, and independent inventors.',
    premise: 'An abandoned radio station has begun broadcasting messages from tomorrow. Detective Nova Reed and courier Jax Carter have one night to trace the signal. You arrive with a message neither of them expected.',
    rules: ['Technology leaves clues, not easy answers.', 'The harbor is built by ordinary people, not just powerful corporations.', 'Trust is earned through choices, not mind reading.'],
    ar: { name: 'ميناء النيون', genre: 'غموض المستقبل', tagline: 'وراء كل ضوء في الميناء حكاية.', setting: 'مدينة ساحلية مستقبلية بقطارات معلّقة ومقاهٍ مضيئة بالمطر ومخترعين مستقلين.', premise: 'تبدأ محطة راديو مهجورة ببث رسائل من الغد. أمام المحققة نوفا والساعي جاكس ليلة واحدة لتتبّع الإشارة، وتصل أنت برسالة غير متوقعة.', rules: ['التكنولوجيا تترك أدلة لا حلولاً جاهزة.', 'يصنع المدينة سكانها العاديون أيضًا.', 'تُبنى الثقة بالاختيارات، لا بقراءة الأفكار.'] },
    ko: { name: '네온 하버', genre: '사이버펑크 미스터리', tagline: '항구의 불빛마다 이야기가 숨어 있다.', setting: '고가 열차와 빗속에 빛나는 카페, 독립 발명가들이 모여 사는 근미래 태평양 연안 도시.', premise: '버려진 라디오 방송국에서 내일로부터 온 메시지가 흘러나오기 시작했다. 탐정 노바 리드와 배달부 잭스 카터에게 주어진 시간은 단 하룻밤. 신호를 쫓는 두 사람 앞에, 누구도 예상하지 못한 메시지를 가진 당신이 나타난다.', rules: ['기술은 쉬운 답이 아니라 단서를 남긴다.', '항구를 만든 건 거대 기업만이 아니라 평범한 사람들이다.', '신뢰는 마음을 읽어서가 아니라 선택으로 쌓인다.'] },
    ja: { name: 'ネオン・ハーバー', genre: 'サイバーパンク・ミステリー', tagline: '港の灯りのひとつひとつに、物語が隠れている。', setting: '高架鉄道と雨にきらめくカフェ、独立系の発明家たちが暮らす、近未来の太平洋岸の街。', premise: '廃墟となったラジオ局から、明日からのメッセージが流れ始めた。探偵ノヴァ・リードと運び屋ジャックス・カーターに与えられた時間は、たった一晩。信号を追うふたりの前に、誰も予想しなかったメッセージを携えたあなたが現れる。', rules: ['テクノロジーが残すのは簡単な答えではなく、手がかりだ。', '港を築いたのは巨大企業だけでなく、ごく普通の人々だ。', '信頼は心を読むことではなく、選択によって積み重なる。'] },
    zh: { name: '霓虹港', genre: '赛博朋克悬疑', tagline: '港口的每一盏灯光，都藏着一个故事。', setting: '一座近未来的太平洋沿岸城市，高架列车穿城而过，雨中的咖啡馆亮着灯，独立发明家们在这里生活。', premise: '一座废弃的电台开始播放来自明天的讯息。侦探诺娃·里德和快递员杰克斯·卡特只有一夜时间追踪信号。就在这时，你带着一条谁也没料到的讯息出现了。', rules: ['科技留下的是线索，而不是轻松的答案。', '港口不只由大企业建成，更由普通人建成。', '信任靠选择赢得，而不是靠读心。'] },
  },
  {
    id: 'evergreen-hollow', name: 'Evergreen Hollow', genre: 'Cozy fantasy',
    tagline: 'A little magic. A place to belong.',
    setting: 'A forest village inspired by the Pacific Northwest, with lantern bridges, giant cedars, and a greenhouse full of fireflies.',
    premise: 'The village lanterns dim whenever someone forgets a treasured memory. Botanist Willow Vale and ranger Rowan Ash are searching for the missing light. A spare room above the greenhouse has your name on it.',
    rules: ['Magic grows through care and patience.', 'Memories belong to the person who shares them.', 'Small acts of kindness can change the village.'],
    ar: { name: 'وادي الخضرة', genre: 'فانتازيا دافئة', tagline: 'قليل من السحر، ومكان تنتمي إليه.', setting: 'قرية غابية بجسور مضيئة وأشجار أرز عملاقة وبيت زجاجي مليء باليراعات.', premise: 'تخفت فوانيس القرية عندما تُنسى ذكرى عزيزة. تبحث عالمة النبات ويلو والحارس روان عن الضوء المفقود، وهناك غرفة شاغرة تنتظرك فوق البيت الزجاجي.', rules: ['ينمو السحر بالعناية والصبر.', 'تبقى الذكريات ملكًا لمن يشاركها.', 'يمكن للطف صغير أن يغيّر القرية.'] },
    ko: { name: '에버그린 할로', genre: '코지 판타지', tagline: '약간의 마법, 그리고 내가 머물 곳.', setting: '태평양 북서부에서 영감을 받은 숲속 마을. 등불이 걸린 다리와 거대한 삼나무, 반딧불이로 가득한 온실이 있다.', premise: '누군가 소중한 기억을 잊을 때마다 마을의 등불이 희미해진다. 식물학자 윌로 베일과 레인저 로완 애시는 사라진 빛을 찾아 나섰다. 그리고 온실 위층의 빈방 하나가 당신을 기다리고 있다.', rules: ['마법은 정성과 인내로 자란다.', '기억은 그것을 나누는 사람의 것이다.', '작은 친절이 마을을 바꿀 수 있다.'] },
    ja: { name: 'エバーグリーン・ホロウ', genre: '癒やし系ファンタジー', tagline: '少しの魔法と、自分の居場所。', setting: '太平洋岸北西部に着想を得た森の村。ランタンの灯る橋と巨大な杉の木、ホタルでいっぱいの温室がある。', premise: '誰かが大切な記憶を忘れるたびに、村のランタンは光を失っていく。植物学者ウィロー・ヴェイルとレンジャーのローワン・アッシュは、消えた光を探しに出た。そして温室の上の空き部屋が、あなたを待っている。', rules: ['魔法は思いやりと忍耐で育つ。', '記憶は、それを分かち合う人のものだ。', '小さな親切が村を変えることもある。'] },
    zh: { name: '常青谷', genre: '治愈系奇幻', tagline: '一点点魔法，一个归属之地。', setting: '一座灵感来自太平洋西北地区的森林村庄，有挂着灯笼的桥、参天的雪松，和一座满是萤火虫的温室。', premise: '每当有人忘记一段珍贵的记忆，村里的灯笼就会黯淡下来。植物学家薇洛·维尔和护林员罗文·阿什正在寻找消失的光。而温室楼上的一间空房，正等着你入住。', rules: ['魔法因用心与耐心而生长。', '记忆属于分享它的人。', '微小的善意也能改变整个村庄。'] },
  },
  {
    id: 'astra-frontier', name: 'Astra Frontier', genre: 'Space adventure',
    tagline: 'Somewhere out there, your crew is waiting.',
    setting: 'An optimistic frontier of independent spaceports, sandstone moons, and ships held together by ingenious mechanics.',
    premise: 'Captain Skye Morgan has found a star map that ends at a supposedly empty sector. Mechanic Orion Knox insists the ship is almost ready. There is one empty seat at the crew table, and the next departure is yours to consider.',
    rules: ['Every crew member gets a voice.', 'Strange discoveries begin with curiosity, not conquest.', 'Ships need real repairs, and adventures need teamwork.'],
    ar: { name: 'حدود أسترا', genre: 'مغامرة فضائية', tagline: 'في مكان ما، ينتظرك طاقمك.', setting: 'حدود فضائية متفائلة بمحطات مستقلة وأقمار صخرية وسفن يصلحها ميكانيكيون مبدعون.', premise: 'تجد القائدة سكاي خريطة تنتهي في قطاع يُظن أنه فارغ. يؤكد أوريون أن السفينة جاهزة تقريبًا. هناك مقعد شاغر على مائدة الطاقم، والرحلة القادمة بانتظار قرارك.', rules: ['لكل فرد في الطاقم صوت.', 'تبدأ الاكتشافات بالفضول لا بالغزو.', 'تحتاج السفن للإصلاح والمغامرات للتعاون.'] },
    ko: { name: '아스트라 프런티어', genre: '우주 모험', tagline: '저 너머 어딘가에서 당신의 승무원들이 기다리고 있다.', setting: '독립 우주항과 사암빛 위성, 솜씨 좋은 정비사들이 간신히 붙들어 놓은 우주선들이 오가는 희망찬 개척지.', premise: '스카이 모건 선장이 아무것도 없다고 알려진 구역에서 끝나는 별 지도를 손에 넣었다. 정비사 오리온 녹스는 배가 거의 준비됐다고 장담한다. 승무원 식탁에 남은 빈자리는 하나. 다음 출항에 함께할지는 당신이 정할 차례다.', rules: ['승무원 모두에게 발언권이 있다.', '낯선 발견은 정복이 아니라 호기심에서 시작된다.', '배는 제대로 고쳐야 하고, 모험에는 팀워크가 필요하다.'] },
    ja: { name: 'アストラ・フロンティア', genre: '宇宙冒険', tagline: 'この宇宙のどこかで、あなたのクルーが待っている。', setting: '独立系の宇宙港に砂岩色の衛星、腕利きの整備士たちがなんとか持たせている宇宙船が行き交う、希望に満ちた開拓地。', premise: 'スカイ・モーガン船長が手に入れたのは、何もないとされる宙域で途切れる星図。整備士オリオン・ノックスは、船の準備はほぼ整ったと言い張る。クルーの食卓に残る空席はひとつ。次の出航に加わるかどうかは、あなたが決める番だ。', rules: ['クルー全員に発言権がある。', '未知の発見は、征服ではなく好奇心から始まる。', '船にはちゃんとした修理が、冒険にはチームワークが必要だ。'] },
    zh: { name: '星界边疆', genre: '太空冒险', tagline: '在宇宙的某处，你的船员正在等你。', setting: '一片充满希望的边疆，这里有独立太空港、砂岩色的卫星，以及靠巧手机械师勉强维系的飞船。', premise: '斯凯·摩根船长找到了一张星图，终点竟是一片据说空无一物的星域。机械师奥利安·诺克斯坚称飞船差不多准备好了。船员餐桌旁还空着一个座位，下一次启航是否同行，由你来决定。', rules: ['每位船员都有发言权。', '奇异的发现始于好奇，而非征服。', '飞船需要真正的修理，冒险需要团队合作。'] },
  },
  {
    id: 'crownfall-city', name: 'Crownfall City', genre: 'Superhero stories',
    tagline: 'You do not need a cape to matter.',
    setting: 'A hopeful coastal metropolis of art-deco towers, rooftop gardens, and neighbors who help one another.',
    premise: 'A strange pulse is silencing the city one neighborhood at a time. Sound-powered hero Echo Lane and shield engineer Atlas Gray are following the quiet. Your neighborhood has just gone silent, and someone is knocking.',
    rules: ['Protecting people matters more than fame.', 'Powers have limits, and teamwork matters.', 'Citizens have lives beyond the next emergency.'],
    ar: { name: 'مدينة كراونفول', genre: 'حكايات أبطال', tagline: 'لا تحتاج إلى عباءة لتصنع فرقًا.', setting: 'مدينة ساحلية متفائلة بأبراج أنيقة وحدائق فوق الأسطح وجيران يتعاونون.', premise: 'تسكت نبضة غريبة أحياء المدينة واحدًا تلو الآخر. تتبّع البطلة إيكو ومهندس الدروع أطلس هذا الصمت. صمت حيّك الآن، وهناك من يطرق الباب.', rules: ['حماية الناس أهم من الشهرة.', 'للقوى حدود، وللتعاون أهمية.', 'للسكان حياة تتجاوز الطوارئ.'] },
    ko: { name: '크라운폴 시티', genre: '슈퍼히어로 이야기', tagline: '망토가 없어도 당신은 충분히 소중하다.', setting: '아르데코 빌딩과 옥상 정원, 서로 돕는 이웃들이 있는 희망찬 해안 대도시.', premise: '정체불명의 파동이 도시를 한 동네씩 침묵에 빠뜨리고 있다. 소리의 힘을 쓰는 히어로 에코 레인과 방어막 엔지니어 아틀라스 그레이가 그 정적을 뒤쫓는다. 방금 당신의 동네도 고요해졌고, 누군가 문을 두드린다.', rules: ['사람을 지키는 일이 명성보다 중요하다.', '능력에는 한계가 있기에 팀워크가 중요하다.', '시민들에게는 다음 위기 너머의 삶이 있다.'] },
    ja: { name: 'クラウンフォール・シティ', genre: 'スーパーヒーロー物語', tagline: 'マントがなくても、あなたは大切な存在だ。', setting: 'アールデコ様式の高層ビルと屋上庭園、助け合う隣人たちがいる、希望あふれる海辺の大都市。', premise: '謎の波動が、街を一地区ずつ沈黙させている。音の力を操るヒーロー、エコー・レーンとシールドエンジニアのアトラス・グレイがその静寂を追う。たった今、あなたの街も静まり返り、誰かがドアをノックしている。', rules: ['人を守ることは名声よりも大切だ。', '力には限界がある。だからこそチームワークが大切だ。', '市民には、次の危機の先にも続く暮らしがある。'] },
    zh: { name: '冠落城', genre: '超级英雄故事', tagline: '没有披风，你也同样重要。', setting: '一座充满希望的海滨大都市，有装饰艺术风格的高楼、屋顶花园，以及互相帮助的邻里。', premise: '一股神秘的脉冲正让城市一个街区接一个街区地陷入沉默。声波英雄艾可·莱恩和护盾工程师阿特拉斯·格雷正在追踪这片寂静。就在刚才，你所在的街区也安静了下来——有人在敲门。', rules: ['保护人们比名声更重要。', '能力有极限，所以团队合作很重要。', '市民的生活远不止下一场危机。'] },
  },
];

export const findCharacterWorld = (id: string | undefined) => characterWorlds.find(world => world.id === id);
