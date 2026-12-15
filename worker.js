
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Проверка связи с сервером
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("OTC AI SIGNAL is running");
    }
    // Проверка Durable Object
   if (request.method === "GET" && url.pathname === "/feed-check") {
  if (!env.SETUP_KEY) {
    return new Response("Missing SETUP_KEY", { status: 500 });
  }

  const auth = request.headers.get("Authorization");

  if (auth !== `Bearer ${env.SETUP_KEY}`) {
    return new Response("Forbidden", { status: 403 });
  }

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
    this.ws = null;
    this.buffer = "";
    this.handshakeDone = false;
    this.status = "disconnected";
    this.lastTick = null;
    this.lastCandle = null;
    this.tickCount = 0;
    this.candleCount = 0;
    this.lastError = null;
  }

  send(target, args) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not open");
    }

    this.ws.send(JSON.stringify({
      type: 1,
      target,
      arguments: args
    }) + "\x1e");
  }

  async connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN &&
        this.handshakeDone) {
      return;
    }

    this.status = "connecting";
    this.lastError = null;
    this.buffer = "";
    this.handshakeDone = false;

    const ws = new WebSocket(
      "wss://biquote.io/hubs/tick"
    );

    this.ws = ws;

    await new Promise((resolve, reject) => {
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error("SignalR handshake timeout"));
        }
      }, 10000);

      const fail = (error) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(error);
        }
      };

      ws.addEventListener("open", () => {
        ws.send(
          JSON.stringify({
            protocol: "json",
            version: 1
          }) + "\x1e"
        );
      });

      ws.addEventListener("message", async (event) => {
        try {
          const data = typeof event.data === "string"
            ? event.data
            : new TextDecoder().decode(event.data);

          this.buffer += data;

          const frames = this.buffer.split("\x1e");
          this.buffer = frames.pop() || "";

          for (const frame of frames) {
            if (!frame) continue;

            const message = JSON.parse(frame);

            if (!this.handshakeDone) {
              if (message.error) {
                throw new Error(message.error);
              }

              this.handshakeDone = true;
              this.status = "connected";

              this.send("Subscribe", [["EURUSD"]]);
              this.send(
                "SubscribeCandles",
                [["EURUSD"], "1m"]
              );

              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                resolve();
              }

              continue;
            }

            if (message.type === 1) {
              if (message.target === "ReceiveTick") {
                this.lastTick = message.arguments?.[0] || null;
                this.tickCount++;
              }

              if (message.target === "ReceiveCandle") {
  const candle = message.arguments?.[0] || null;

  if (candle) {
    this.lastCandle = candle;
    this.candleCount++;

    this.ctx.waitUntil(
      this.saveCandle(candle).catch((error) => {
        this.lastError = "D1 save error: " + error.message;
      })
    );
  }
}
            }

            if (message.type === 7) {
              this.lastError = message.error || "SignalR closed";
              this.status = "disconnected";
            }
          }
        } catch (error) {
          this.lastError = error.message;
          fail(error);
        }
      });

      ws.addEventListener("error", () => {
        this.lastError = "WebSocket connection error";
        fail(new Error(this.lastError));
      });

      ws.addEventListener("close", (event) => {
        this.status = "disconnected";
        this.lastError =
          "WebSocket closed: " + event.code;
        fail(new Error(this.lastError));
      });
    });
  }
  async saveCandle(candle) {
    await this.env.DB.prepare(`
      INSERT INTO candles (
        symbol,
        timeframe,
        open_time,
        open,
        high,
        low,
        close,
        volume,
        tick_volume,
        source
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(symbol, timeframe, open_time)
      DO UPDATE SET
        open = excluded.open,
        high = excluded.high,
        low = excluded.low,
        close = excluded.close,
        volume = excluded.volume,
        tick_volume = excluded.tick_volume,
        source = excluded.source
    `).bind(
      candle.symbol || "EURUSD",
      candle.interval || "1m",
           new Date(candle.openTime).toISOString(),
      Number(candle.open),
      Number(candle.high),
      Number(candle.low),
      Number(candle.close),
      candle.volume ?? null,
      candle.tickVolume ?? null,
      candle.source ?? null
    ).run();
  }
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname !== "/check") {
      return new Response("Not found", { status: 404 });
    }

    try {
      await this.connect();

      return Response.json({
        status: this.status,
        symbol: "EURUSD",
        timeframe: "1m",
        tick_count: this.tickCount,
        candle_count: this.candleCount,
        last_tick: this.lastTick,
        last_candle: this.lastCandle,
        error: this.lastError
      });
    } catch (error) {
      this.status = "connection_failed";
      this.lastError = error.message;

      return Response.json({
        status: this.status,
        error: this.lastError
      }, { status: 502 });
    }
  }
}
