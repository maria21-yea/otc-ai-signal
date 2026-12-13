
export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("OTC AI SIGNAL is running");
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
          "Бот создан и подключён!\n\n" +
          "📊 Получить сигнал\n" +
          "📈 Статистика\n" +
          "📋 История\n\n" +
          "Режим: тестовый.";
      } else if (text.includes("Получить сигнал")) {
        answer =
          "⏳ Анализ пока не подключён.\n" +
          "Случайные сигналы не выдаю.";
      } else if (text.includes("Статистика")) {
        answer = "📈 Статистика пока пуста.";
      } else if (text.includes("История")) {
        answer = "📋 История пока пуста.";
      } else {
        answer = "Напиши /start для запуска меню.";
      }

      await fetch(
        `https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            chat_id: chatId,
            text: answer
          })
        }
      );

      return new Response("OK");

    } catch (error) {
      return new Response("Webhook error", { status: 500 });
    }
  }
};
