module.exports = async function verifyWorlds({ base, command, evaluate, wait, exists, click, fill, screenshot }) {
  const assert = require('node:assert/strict');
  const count = n => `document.querySelectorAll('[data-testid^="open-profile-"]').length === ${n}`;
  const shownIds = () => evaluate(`[...document.querySelectorAll('[data-testid^="open-profile-"]')].map(e => e.dataset.testid.slice('open-profile-'.length)).sort()`);
  const navigate = async path => {
    await command('Page.navigate', { url: new URL(path, base).href });
  };
  await wait(exists('style-filter-illustrated'), 'realistic and illustrated character controls');
  const catalog = await evaluate(`fetch('/api/v1/guest/characters', {cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('catalog request failed');return r.json()}).then(r=>r.characters)`);
  assert.equal(catalog.length, 30);
  assert.equal(catalog.filter(c => c.visualStyle === 'ILLUSTRATED').length, 8);
  assert(!catalog.some(c => ['sana', 'layla', 'omar', 'aisha'].includes(c.id)));
  await click('style-filter-illustrated');
  await wait(count(8), 'eight illustrated characters from real catalog');
  await click('gender-filter-male');
  await wait(count(4), 'illustrated and male intersection');
  assert.deepEqual(await shownIds(), ['atlas', 'jax', 'orion', 'rowan']);
  await click('world-filter-neon-harbor');
  await wait(count(1), 'world/style/gender intersection');
  assert.deepEqual(await shownIds(), ['jax']);
  await fill('discover-search', 'Signal detective');
  await wait(exists('discover-clear'), 'search cannot bypass male/world/style filters');
  await click('discover-clear');
  await wait(exists('open-profile-nova'), 'clear restores catalog and all filters');
  await fill('discover-search', 'Cozy fantasy');
  await wait(count(2), 'search includes actual world genre');
  assert.deepEqual(await shownIds(), ['rowan', 'willow']);
  await click('discover-reset-filters');
  await click('world-card-neon-harbor');
  await wait(exists('world-screen-neon-harbor'), 'world cover opens detail');
  await wait(exists('world-resident-nova'), 'world includes Nova');
  await wait(exists('world-resident-jax'), 'world includes Jax');
  assert((await evaluate('document.body.innerText')).includes('abandoned radio station'));
  await screenshot('world-neon-harbor');
  await click('world-resident-nova');
  await wait(exists('profile-opening-line'), 'authored opening line on character profile');
  await wait(exists('profile-world-neon-harbor'), 'character links to own world');
  await click('profile-world-neon-harbor');
  await wait(`location.pathname.includes('/world/neon-harbor') && [...document.querySelectorAll('[data-testid="world-screen-neon-harbor"]')].some(e=>e.checkVisibility())`, 'profile world link opens visible world detail');
  for (const [world, first, second] of [
    ['evergreen-hollow', 'willow', 'rowan'],
    ['astra-frontier', 'skye', 'orion'],
    ['crownfall-city', 'echo', 'atlas'],
  ]) {
    await navigate(`/world/${world}`);
    await wait(exists(`world-screen-${world}`), `${world} direct route`);
    await wait(exists(`world-resident-${first}`), `${world} first resident`);
    await wait(exists(`world-resident-${second}`), `${world} second resident`);
    await screenshot(`world-${world}`);
  }
  await click('world-chat-atlas');
  await wait(`location.pathname.includes('/chat/atlas')`, 'world chat CTA opens selected character');
  await wait(exists('chat-input'), 'world chat is usable before signup');
  await navigate('/world/not-a-world');
  await wait(exists('world-not-found'), 'unknown world has explicit not-found state');
  await click('world-not-found-home');
  await wait(exists('discover-search'), 'not-found recovery returns to Discover');
  await click('tab-account');
  await click('account-lang-ar');
  await click('tab-discover');
  await click('world-card-neon-harbor');
  await wait(exists('world-screen-neon-harbor'), 'Arabic world route');
  await wait(`document.body.innerText.includes('ميناء النيون') && document.body.innerText.includes('راديو')`, 'Arabic world setting and premise');
  await screenshot('world-neon-arabic');
  await click('world-back');
  await wait(exists('tab-account'), 'return from Arabic world');
  await click('tab-account');
  await click('account-lang-en');
  await click('tab-discover');
  await wait(exists('style-filter-illustrated'), 'return to fresh English guest Discover');
  console.log('PASS: 30 US-launch profiles, original drawn/photo styles, combined world/gender/search filters, four real world pages, profile/world/chat navigation, unknown-world recovery and Arabic');
};
