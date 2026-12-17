// 구형 iOS Safari(회사 EFB iPad 등) 대응: ReadableStream 'for await' 반복 지원이 없으면 채워 넣는다.
// pdf.js 6.x는 getTextContent·압축 해제에서 for await (… of ReadableStream)을 쓴다.
// 없으면 "undefined is not a function (near '...t of e...')" 오류로 PDF를 못 읽는다.
if (typeof ReadableStream !== 'undefined' && !ReadableStream.prototype[Symbol.asyncIterator]) {
  const values = function ({ preventCancel = false } = {}) {
    const reader = this.getReader();
    return {
      async next() {
        try {
          const r = await reader.read();
          if (r.done) reader.releaseLock();
          return r;
        } catch (e) { reader.releaseLock(); throw e; }
      },
      async return(value) {
        if (!preventCancel) { const p = reader.cancel(value); reader.releaseLock(); await p; }
        else reader.releaseLock();
        return { done: true, value };
      },
      [Symbol.asyncIterator]() { return this; },
    };
  };
  if (!ReadableStream.prototype.values) ReadableStream.prototype.values = values;
  ReadableStream.prototype[Symbol.asyncIterator] = ReadableStream.prototype.values;
}
