/**
 * RTL(아랍어) 안전 규칙.
 * 물리 방향(left/right) 대신 논리 방향(start/end)을 사용하도록 강제한다.
 */
const PHYSICAL_STYLE_PROPS = [
  'marginLeft',
  'marginRight',
  'paddingLeft',
  'paddingRight',
  'borderLeftWidth',
  'borderRightWidth',
  'borderLeftColor',
  'borderRightColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
];

export const rtlStyleRule = {
  'no-restricted-syntax': [
    'error',
    {
      selector: `Property[key.name=/^(${PHYSICAL_STYLE_PROPS.join('|')})$/]`,
      message:
        'RTL 지원을 위해 left/right 대신 start/end 계열 속성(marginStart, paddingEnd 등)을 사용하세요.',
    },
    {
      selector: "Property[key.name='textAlign'][value.value=/^(left|right)$/]",
      message:
        "RTL 지원을 위해 textAlign은 'left'/'right' 대신 'auto' 또는 방향 유틸을 사용하세요.",
    },
  ],
};
