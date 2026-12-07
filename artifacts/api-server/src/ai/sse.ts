/**
 * Server-Sent Events 스트림에서 `data:` 페이로드를 하나씩 꺼낸다.
 * 여러 줄의 data 필드는 "\n"으로 합친다 (SSE 명세).
 */
export async function* readSseData(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string, void, undefined> {
  const decoder = new TextDecoder();
  let buffer = '';
  let dataLines: string[] = [];

  const flushEvent = function* () {
    if (dataLines.length) yield dataLines.join('\n');
    dataLines = [];
  };

  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      if (line === '') {
        yield* flushEvent();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
      // event:, id:, retry:, 주석(:) 라인은 현재 사용하지 않는다.
    }
  }
  buffer += decoder.decode();
  if (buffer.startsWith('data:')) dataLines.push(buffer.slice(5).replace(/^ /, ''));
  yield* flushEvent();
}
