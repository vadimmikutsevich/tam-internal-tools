function configureTransport() {
  // Сохраняем системный порядок DNS для внутренних адресов за VPN.
  try {
    const dns = require("node:dns");
    if (typeof dns.setDefaultResultOrder === "function") {
      dns.setDefaultResultOrder("verbatim");
    }
  } catch {
    // Оставляем настройки среды выполнения.
  }

  // Разрешаем автоматический выбор IPv4 или IPv6.
  try {
    const { Agent, setGlobalDispatcher } = require("undici");
    setGlobalDispatcher(
      new Agent({
        connect: { family: 0 },
        connectTimeout: 30_000,
        headersTimeout: 30_000,
        bodyTimeout: 120_000,
      }),
    );
  } catch {
    // Оставляем настройки среды выполнения.
  }
}

module.exports = { configureTransport };
