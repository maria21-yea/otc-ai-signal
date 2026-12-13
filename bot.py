
import os
import logging
from telegram import Update, ReplyKeyboardMarkup
from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    ContextTypes,
    filters,
)

logging.basicConfig(level=logging.INFO)
TOKEN = os.getenv("BOT_TOKEN")

keyboard = [
    ["📊 Получить сигнал"],
    ["📈 Статистика", "📋 История"],
    ["⚙️ Настройки"],
]

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        "Привет! Я OTC AI SIGNAL.\n\n"
        "Помогаю анализировать валютные OTC-пары.\n"
        "Пока работаю в тестовом режиме.",
        reply_markup=ReplyKeyboardMarkup(
            keyboard, resize_keyboard=True
        ),
    )

async def menu(update: Update, context: ContextTypes.DEFAULT_TYPE):
    text = update.message.text

    if text == "📊 Получить сигнал":
        answer = (
            "⏳ Анализ котировок пока не подключён.\n"
            "Я не буду выдавать случайные BUY/SELL."
        )
    elif text == "📈 Статистика":
        answer = "Статистика появится после тестирования сигналов."
    elif text == "📋 История":
        answer = "История сигналов пока пуста."
    else:
        answer = "Настройки: валютные OTC-пары, M1, экспирация 1 минута."

    await update.message.reply_text(answer)

def main():
    if not TOKEN:
        raise RuntimeError("Не задан BOT_TOKEN")

    app = Application.builder().token(TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, menu))
    app.run_polling()

if __name__ == "__main__":
    main()
