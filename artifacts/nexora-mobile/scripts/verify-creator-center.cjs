module.exports = async function verifyCreatorCenter({ ar, command, evaluate, wait, exists, click, screenshot }) {
  const assert = require('node:assert/strict');
  const normalize = (value) => value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.').replace(/٬/g, ',');
  const text = async (id) => normalize(await evaluate(`document.querySelector('[data-testid="${id}"]')?.textContent || ''`));
  const replaceAmount = async (value) => {
    await click('creator-amount');
    await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
    await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65 });
    await command('Input.insertText', { text: value });
  };

  await click('account-creator-center');
  await wait(`location.pathname === '/creator' && (${exists('creator-draft-notice')})`, 'Creator Center navigation');
  const disclosure = await text('creator-draft-notice');
  if (!ar) {
    assert.match(disclosure, /draft|propos/i, 'draft status must be prominent');
    assert.match(await evaluate('document.body.innerText'), /not active|not live|not enabled|not available|no payouts/i, 'no claim of operational monetization');
  } else {
    assert.match(disclosure, /مسودة|مقترح|اقتراح/, 'Arabic draft notice');
  }
  for (const [id, rate] of [['chat', '30'], ['content', '80'], ['tips', '90']]) {
    assert((await text(`creator-rate-${id}`)).includes(rate), 'approved draft percentage');
  }
  const backX = await evaluate(`document.querySelector('[data-testid="creator-back"]').getBoundingClientRect().x`);
  assert(ar ? backX > 187 : backX < 187, 'header navigation respects reading direction');
  await screenshot(`creators-${ar ? 'ar' : 'en'}-overview`);

  await click('creator-channel-chat');
  await replaceAmount('123.45');
  await wait(`document.querySelector('[data-testid="creator-result-creator"]')?.textContent`, 'calculator output');
  assert((await text('creator-result-creator')).includes('37.04'), 'chat example rounds to nearest cent');
  assert((await text('creator-result-platform')).includes('86.41'), 'platform receives the remaining cents');
  await click('creator-channel-content');
  assert((await text('creator-result-creator')).includes('98.76'), 'content example is 80%');
  await click('creator-channel-tips');
  assert((await text('creator-result-creator')).includes('111.11'), 'tip example is 90% with half-up rounding');

  for (const invalid of ['-1', '123.456', '1000000.01', 'abc', '']) {
    await replaceAmount(invalid);
    await wait(exists('creator-amount-error'), 'invalid amount feedback');
    assert(!/\d/.test(await text('creator-result-creator')), 'invalid input must not invent an earnings balance');
  }
  await click('creator-channel-chat');
  await replaceAmount(ar ? '١٢٣٫٤٥' : '123.45');
  await wait(`!(${exists('creator-amount-error')})`, 'valid amount clears input error');
  assert((await text('creator-result-creator')).includes('37.04'), 'Arabic digits and decimal mark calculate correctly');
  await screenshot(`creators-${ar ? 'ar' : 'en'}-calculator`);
  const grant = (await text('creator-grant')).replace(/,/g, '');
  assert(grant.includes('1200') && grant.includes('3600'), 'selected-creator grant uses approved monthly and three-month amounts');
  assert((await text('creator-basis')).length > 50, 'calculation basis and rounding are disclosed');
  assert(!(await evaluate(`[...document.querySelectorAll('[role="button"], button')].filter(e => e.checkVisibility()).some(e => /^(withdraw|cash out|سحب|اسحب)/i.test(e.textContent.trim()))`)), 'do not offer a nonworking cash-out action');
  await click('creator-back');
  await wait(`location.pathname.endsWith('/account') && (${exists('account-email')})`, 'back to Account');
  console.log(`PASS: ${ar ? 'Arabic/RTL' : 'English'} Creator Center, draft terms, grant, all three calculations and invalid-input handling`);
};
