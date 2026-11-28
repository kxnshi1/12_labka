import "@testing-library/jest-dom/vitest"; // toBeInTheDocument, toBeDisabled ...
import { cleanup } from "@testing-library/react";
import { server } from "./server.js";

// Защита от известной несовместимости jsdom + fetch: jsdom подменяет
// AbortController, а встроенный fetch Node его не узнаёт («Expected signal to be
// an instance of AbortSignal»). Если у вас такой ошибки нет, блок ничего не делает.
function patchFetchSignalIfNeeded() {
  try {
    new Request("http://localhost/", { signal: new AbortController().signal });
  } catch {
    const original = globalThis.fetch;
    globalThis.fetch = (input, init) => {
      if (init && init.signal) {
        const { signal, ...rest } = init; // в тестах отмена запроса не нужна
        return original(input, rest);
      }
      return original(input, init);
    };
  }
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  patchFetchSignalIfNeeded(); // после listen: MSW уже подменил fetch
});
afterEach(() => {
  server.resetHandlers(); // сбросить подмены, сделанные внутри теста
  cleanup();
  localStorage.clear(); // токен из одного теста не должен попасть в другой
  vi.restoreAllMocks(); // снять шпионов (например, на alert)
});
afterAll(() => server.close());
