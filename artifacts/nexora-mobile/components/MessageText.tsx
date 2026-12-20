import React from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { langProps } from '@/lib/text-lang';
import { splitNarration } from '@/lib/narration';

/**
 * 말풍선 글자. (괄호)·*별표* 행동 묘사는 대사와 구분되게
 * 작고 기울어진 흐린 글씨로, 맨 앞/끝 묘사는 별도 줄로 보여 준다.
 */
export function MessageText({ text, style, color, actionColor }: {
  text: string;
  style?: StyleProp<TextStyle>;
  color: string;
  actionColor: string;
}) {
  const parts = splitNarration(text);
  return (
    <Text selectable style={[style, { color, writingDirection: 'auto' }]} {...langProps(text)}>
      {parts.map((p, i) =>
        p.kind === 'action' ? (
          <Text key={i} style={{ color: actionColor, fontStyle: 'italic', fontSize: 13.5, lineHeight: 20, letterSpacing: -0.1 }}>
            {p.text}
          </Text>
        ) : p.kind === 'speaker' ? (
          <Text key={i} style={{ fontWeight: '700' }}>{`[${p.text}] : `}</Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        ),
      )}
    </Text>
  );
}
