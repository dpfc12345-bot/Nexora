module.exports = async function verifyCharacterArt({ base, command, evaluate, wait, exists, click, screenshot }) {
  const assert = require('node:assert/strict');
  await wait(exists('discover-search'), 'guest discovery for artwork checks');
  const catalog = await evaluate(`fetch('/api/v1/guest/characters').then(r=>r.json()).then(r=>r.characters)`);
  assert.equal(catalog.length, 30);
  await wait(`document.querySelectorAll('[data-testid^="open-profile-"]').length === 30`, 'all discovery cards committed');
  for (const character of catalog) {
    const selector = JSON.stringify(`[data-testid="open-profile-${character.id}"]`);
    await evaluate(`document.querySelector(${selector}).scrollIntoView({block:'center'})`);
    await wait(`(() => {
      const img = document.querySelector(${selector})?.querySelector('img');
      return img?.complete && img.naturalWidth === 900 && img.naturalHeight === 1200
        && decodeURIComponent(img.currentSrc).includes(${JSON.stringify(`justu-${character.portrait}-scene`)});
    })()`, `${character.name} loads its own portrait scene`);
  }
  await click('style-filter-illustrated');
  await wait(`document.querySelectorAll('[data-testid^="open-profile-"]').length === 8`, 'eight illustrated scenes');
  const top = `(() => {
    window.scrollTo(0,0);
    for (const e of document.querySelectorAll('div')) if (['auto','scroll'].includes(getComputedStyle(e).overflowY)) e.scrollTop=0;
  })()`;
  for (const id of ['nova', 'willow', 'skye', 'echo']) {
    await evaluate(`document.querySelector('[data-testid="open-profile-${id}"]').scrollIntoView({block:'center'})`);
    await evaluate(`Promise.all([...document.querySelectorAll('[data-testid^="open-profile-"] img')].map(img=>img.decode()))`);
    await screenshot(`art-illustrated-${id}`);
  }
  await evaluate(top);
  await screenshot('art-illustrated-phone');
  await click('style-filter-realistic');
  await wait(`document.querySelectorAll('[data-testid^="open-profile-"]').length === 22`, 'twenty-two realistic scenes');
  await evaluate(top);
  await screenshot('art-realistic-phone');
  await click('style-filter-all');
  await click('open-profile-nova');
  await wait(exists('profile-start-chat'), 'illustrated profile');
  await wait(`[...document.images].some(i=>i.complete && i.naturalHeight===1200 && i.currentSrc.includes('justu-nova-scene'))`, 'profile uses the new action scene');
  await screenshot('art-illustrated-profile');
  await click('profile-start-chat');
  await wait(exists('chat-input'), 'guest chat after new-art profile');
  await wait(`[...document.images].some(i=>i.complete && i.naturalWidth===i.naturalHeight && i.currentSrc.includes('justu-nova') && !i.currentSrc.includes('-scene'))`, 'small avatar keeps the recognizable square face image');
  await screenshot('art-chat-avatar');
  await command('Page.navigate', { url: new URL('/', base).href });
  await wait(exists('discover-search'), 'discovery restored');
  console.log('PASS: all 30 individual scene assets load at 900x1200, all eight illustrated and 22 realistic cards work, profile shows action art and small chat avatar keeps its face portrait');
};
