export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Проверка связи с сервером
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("OTC AI SIGNAL is running");
    }
    // Проверка Durable Object
    if (request.method === "GET" && url.pathname === "/feed-check") {
      const id = env.MARKET_FEED.idFromName("main");
      const feed = env.MARKET_FEED.get(id);
      return await feed.fetch("https://market-feed/check");
    }
    // Безопасная настройка Telegram webhook
    if (request.method === "POST" && url.pathname === "/setup") {
  if (!env.SETUP_KEY || !env.BOT_TOKEN || !env.WEBHOOK_SECRET) {
    return new Response("Missing secrets", { status: 500 });
  }

  const auth = request.headers.get("Authorization");
  if (auth !== `Bearer ${env.SETUP_KEY}`) {
    return new Response("Forbidden", { status: 403 });
  }

  const webhookUrl = `${url.origin}/telegram`;

  const result = await fetch(
    `https://api.telegram.org/bot${env.BOT_TOKEN}/setWebhook`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: env.WEBHOOK_SECRET
      })
    }
  );

  return new Response(await result.text(), {
    headers: { "Content-Type": "application/json" }
  });
}
    // Тест получения OTC-котировок
if (request.method === "POST" && url.pathname === "/test-feed") {
  if (!env.SETUP_KEY || !env.OTCHARTS_API_KEY) {
    return new Response("Missing secrets", { status: 500 });
  }

  const auth = request.headers.get("Authorization");

  if (auth !== `Bearer ${env.SETUP_KEY}`) {
    return new Response("Forbidden", { status: 403 });
  }
  const apiUrl = new URL("https://otcharts.com/v1/usage");
  
  const result = await fetch(apiUrl, {
    headers: {
      "Authorization": `Bearer ${env.OTCHARTS_API_KEY}`,
      "User-Agent": "OTC-AI-SIGNAL/1.0"
    }
  });

  return new Response(await result.text(), {
    status: result.status,
    headers: { "Content-Type": "application/json" }
  });
}
    // Принимаем сообщения только от Telegram
    if (request.method !== "POST" || url.pathname !== "/telegram") {
      return new Response("Not found", { status: 404 });
    }

    if (
      request.headers.get("X-Telegram-Bot-Api-Secret-Token") !==
      env.WEBHOOK_SECRET
    ) {
      return new Response("Unauthorized", { status: 401 });
    }

    try {
      const update = await request.json();
      const message = update.message;

      if (!message || !message.text) {
        return new Response("OK");
      }

      const chatId = message.chat.id;
      const text = message.text;

      let answer;

      if (text === "/start") {
        answer =
          "🤖 OTC AI SIGNAL\n\n" +
          "Бот подключён!\n\n" +
          "📊 Получить сигнал\n" +
          "📈 Статистика\n" +
          "📋 История\n\n" +
          "Режим: тестовый. Анализ котировок ещё не подключён.";
      } else if (text.includes("Получить сигнал")) {
        answer =
          "⏳ Источник OTC-котировок пока не подключён.\n" +
          "Не буду выдавать случайные сигналы за анализ.";
      } else if (text.includes("Статистика")) {
        answer = "📈 Статистика пока пуста.";
      } else if (text.includes("История")) {
        answer = "📋 История пока пуста.";
      } else {
        answer = "Нажми /start, чтобы открыть меню.";
      }

      await fetch(
        `https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: answer,
            reply_markup: {
              keyboard: [
                [{ text: "📊 Получить сигнал" }],
                [{ text: "📈 Статистика" }, { text: "📋 История" }]
              ],
              resize_keyboard: true
            }
          })
        }
      );

      return new Response("OK");
    } catch (error) {
      return new Response("Webhook error", { status: 500 });
    }
  }
};


export class MarketFeed {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/check") {
      return Response.json({
        status: "running",
        signalr_package: "not_connected",
        message: "MarketFeed is ready for SignalR testing"
      });
    }

    return new Response("Not found", { status: 404 });
  }
}
