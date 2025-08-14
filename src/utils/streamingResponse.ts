import { Readable } from "stream";

/**
 * 类似 Python StreamingResponse 的封装
 * @param generatorFn - 生成数据的函数或迭代器
 * @param contentType - Content-Type
 * @returns 可直接 pipe 到 res 的流
 */
export function streamingResponse(
  generatorFn:
    | (() => AsyncGenerator<any, void, unknown>)
    | AsyncGenerator<any, void, unknown>,
  contentType: string = "text/plain; charset=utf-8"
) {
  // 如果传的是函数，先执行得到迭代器
  let iterator =
    typeof generatorFn === "function" ? generatorFn() : generatorFn;

  // 适配 async generator 和普通 generator
  const stream = new Readable({
    async read() {
      try {
        const { value, done } = await iterator.next();
        if (done) {
          this.push(null);
        } else {
          // 按照 SSE 格式输出
          let output: string;
          if (typeof value === "object" && value.event && value.data) {
            // 如果是包含 event 和 data 的对象，按照 SSE 格式输出
            output = `event: ${value.event}\ndata: ${JSON.stringify(
              value.data
            )}\n\n`;
          } else {
            // 否则作为普通数据输出
            output = `data: ${
              typeof value === "object" ? JSON.stringify(value) : String(value)
            }\n\n`;
          }
          this.push(output);
        }
      } catch (err) {
        this.destroy(err);
      }
    },
  });

  return stream;
}
