export class ModelError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.name = 'ModelError';
    this.code = code;
    this.status = status;
  }
}

/** Read provider and proxy SSE, including records split across network chunks. */
export async function* events(stream) {
  if (!stream) throw new ModelError('empty_stream', '服务商没有返回流式内容。');
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let event = 'message';
  let data = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() + '\n\n' : decoder.decode(value, { stream: true });
      if (buffer.length > 1_000_000) throw new ModelError('response_too_large', '模型返回内容过长。');
      for (let newline; (newline = buffer.indexOf('\n')) >= 0;) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        if (!line) {
          if (data.length) yield { event, data: data.join('\n') };
          event = 'message';
          data = [];
        } else if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (data.join('\n').length > 1_000_000) throw new ModelError('response_too_large', '模型返回内容过长。');
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}