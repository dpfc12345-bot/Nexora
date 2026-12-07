import { z } from 'zod';

export const characterWorldIdSchema = z.enum(['neon-harbor', 'evergreen-hollow', 'astra-frontier', 'crownfall-city']);
export type CharacterWorldId = z.infer<typeof characterWorldIdSchema>;

type WorldCopy = { name: string; genre: string; tagline: string; setting: string; premise: string; rules: string[] };
export type CharacterWorld = WorldCopy & { id: CharacterWorldId; ar: WorldCopy };

/** Original, authored fiction. Settings are not claims about live AI capabilities. */
export const characterWorlds: CharacterWorld[] = [
  {
    id: 'neon-harbor', name: 'Neon Harbor', genre: 'Cyberpunk mystery',
    tagline: 'Every light in the harbor hides a story.',
    setting: 'A near-future Pacific coast city of elevated trains, rain-lit cafés, and independent inventors.',
    premise: 'An abandoned radio station has begun broadcasting messages from tomorrow. Detective Nova Reed and courier Jax Carter have one night to trace the signal. You arrive with a message neither of them expected.',
    rules: ['Technology leaves clues, not easy answers.', 'The harbor is built by ordinary people, not just powerful corporations.', 'Trust is earned through choices, not mind reading.'],
    ar: { name: 'ميناء النيون', genre: 'غموض المستقبل', tagline: 'وراء كل ضوء في الميناء حكاية.', setting: 'مدينة ساحلية مستقبلية بقطارات معلّقة ومقاهٍ مضيئة بالمطر ومخترعين مستقلين.', premise: 'تبدأ محطة راديو مهجورة ببث رسائل من الغد. أمام المحققة نوفا والساعي جاكس ليلة واحدة لتتبّع الإشارة، وتصل أنت برسالة غير متوقعة.', rules: ['التكنولوجيا تترك أدلة لا حلولاً جاهزة.', 'يصنع المدينة سكانها العاديون أيضًا.', 'تُبنى الثقة بالاختيارات، لا بقراءة الأفكار.'] },
  },
  {
    id: 'evergreen-hollow', name: 'Evergreen Hollow', genre: 'Cozy fantasy',
    tagline: 'A little magic. A place to belong.',
    setting: 'A forest village inspired by the Pacific Northwest, with lantern bridges, giant cedars, and a greenhouse full of fireflies.',
    premise: 'The village lanterns dim whenever someone forgets a treasured memory. Botanist Willow Vale and ranger Rowan Ash are searching for the missing light. A spare room above the greenhouse has your name on it.',
    rules: ['Magic grows through care and patience.', 'Memories belong to the person who shares them.', 'Small acts of kindness can change the village.'],
    ar: { name: 'وادي الخضرة', genre: 'فانتازيا دافئة', tagline: 'قليل من السحر، ومكان تنتمي إليه.', setting: 'قرية غابية بجسور مضيئة وأشجار أرز عملاقة وبيت زجاجي مليء باليراعات.', premise: 'تخفت فوانيس القرية عندما تُنسى ذكرى عزيزة. تبحث عالمة النبات ويلو والحارس روان عن الضوء المفقود، وهناك غرفة شاغرة تنتظرك فوق البيت الزجاجي.', rules: ['ينمو السحر بالعناية والصبر.', 'تبقى الذكريات ملكًا لمن يشاركها.', 'يمكن للطف صغير أن يغيّر القرية.'] },
  },
  {
    id: 'astra-frontier', name: 'Astra Frontier', genre: 'Space adventure',
    tagline: 'Somewhere out there, your crew is waiting.',
    setting: 'An optimistic frontier of independent spaceports, sandstone moons, and ships held together by ingenious mechanics.',
    premise: 'Captain Skye Morgan has found a star map that ends at a supposedly empty sector. Mechanic Orion Knox insists the ship is almost ready. There is one empty seat at the crew table, and the next departure is yours to consider.',
    rules: ['Every crew member gets a voice.', 'Strange discoveries begin with curiosity, not conquest.', 'Ships need real repairs, and adventures need teamwork.'],
    ar: { name: 'حدود أسترا', genre: 'مغامرة فضائية', tagline: 'في مكان ما، ينتظرك طاقمك.', setting: 'حدود فضائية متفائلة بمحطات مستقلة وأقمار صخرية وسفن يصلحها ميكانيكيون مبدعون.', premise: 'تجد القائدة سكاي خريطة تنتهي في قطاع يُظن أنه فارغ. يؤكد أوريون أن السفينة جاهزة تقريبًا. هناك مقعد شاغر على مائدة الطاقم، والرحلة القادمة بانتظار قرارك.', rules: ['لكل فرد في الطاقم صوت.', 'تبدأ الاكتشافات بالفضول لا بالغزو.', 'تحتاج السفن للإصلاح والمغامرات للتعاون.'] },
  },
  {
    id: 'crownfall-city', name: 'Crownfall City', genre: 'Superhero stories',
    tagline: 'You do not need a cape to matter.',
    setting: 'A hopeful coastal metropolis of art-deco towers, rooftop gardens, and neighbors who help one another.',
    premise: 'A strange pulse is silencing the city one neighborhood at a time. Sound-powered hero Echo Lane and shield engineer Atlas Gray are following the quiet. Your neighborhood has just gone silent, and someone is knocking.',
    rules: ['Protecting people matters more than fame.', 'Powers have limits, and teamwork matters.', 'Citizens have lives beyond the next emergency.'],
    ar: { name: 'مدينة كراونفول', genre: 'حكايات أبطال', tagline: 'لا تحتاج إلى عباءة لتصنع فرقًا.', setting: 'مدينة ساحلية متفائلة بأبراج أنيقة وحدائق فوق الأسطح وجيران يتعاونون.', premise: 'تسكت نبضة غريبة أحياء المدينة واحدًا تلو الآخر. تتبّع البطلة إيكو ومهندس الدروع أطلس هذا الصمت. صمت حيّك الآن، وهناك من يطرق الباب.', rules: ['حماية الناس أهم من الشهرة.', 'للقوى حدود، وللتعاون أهمية.', 'للسكان حياة تتجاوز الطوارئ.'] },
  },
];

export const findCharacterWorld = (id: string | undefined) => characterWorlds.find(world => world.id === id);
