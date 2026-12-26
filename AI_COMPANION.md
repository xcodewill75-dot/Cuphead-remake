# Подключение и архитектура AI Companion

Система **AI Companion** добавляет в игру второго полноценного персонажа (**Магмэна**), которым в реальном времени управляет отдельный контроллер через WebSocket на базе Node.js. При этом существующий локальный и онлайн-мультиплеер, физика, анимации и управление полностью сохранены.

---

## 1. Основные компоненты

- **`src/game/aiTypes.ts`** — строгие TypeScript-схемы телеметрии (`AiCompanionGameState`) и разрешённых команд (`MOVE_LEFT`, `MOVE_RIGHT`, `JUMP`, `SHOOT`, `DASH`, `IDLE`).
- **`src/game/aiCompanionController.ts`** — изолированный `AICompanionController`, который:
  - открывает WebSocket-соединение к серверу (`/ws`);
  - отправляет состояние боя (`ai:state`) каждые ~80 мс;
  - принимает команды (`ai:command`) и преобразует их в `InputState` для второго игрока в реальном времени (`requestAnimationFrame`).
- **`src/game/battleEngine.ts`** — предоставляет `setAiCompanion()` и `getAiTelemetry()` (без изменения основной физики боя).
- **`server.ts`** — изолированный серверный WebSocket-канал (`ai:*`) и безопасное хранение API-ключей.

---

## 2. Как включать и выключать AI Companion

Переключатель доступен сразу в трёх местах:
1. **На карте острова** — кнопка **«ИИ-бот / ИИ: Вкл»** в верхней панели.
2. **В бою с боссом** — кнопка **«ИИ»** в правом верхнем углу и пункт **«AI-Компаньон: Вкл / Выкл»** в меню паузы.
3. **В настройках** — переключатель **«AI-Компаньон (Магмэн)»**.

> Если запущен онлайн-мультиплеер или подключён живой второй игрок с геймпадом, AI Companion автоматически уступает управление живому игроку.

---

## 3. Безопасность и хранение API-ключей

**API-ключи никогда не передаются в HTML или клиентский JavaScript.**  
Секреты задаются только в переменных окружения Node.js-сервера (например, в `.env`, см. `.env.example`):

```env
AI_COMPANION_API_KEY=your_secret_key_here
AI_COMPANION_WS_URL=ws://127.0.0.1:8787
```

- `AI_COMPANION_API_KEY` — проверяется на сервере через `crypto.timingSafeEqual` при подключении внешнего AI-агента или передаётся в заголовках `Authorization: Bearer ...` и `x-api-key` при исходящем подключении сервера к `AI_COMPANION_WS_URL`.
- `AI_COMPANION_WS_URL` — (опционально) адрес внешнего Node.js сервера ИИ, к которому `server.ts` подключается сам.
- Проверить состояние подключения без раскрытия секретов можно через `GET /api/ai/status`.

---

## 4. Способы подключения внешнего ИИ

### Вариант A: Внешний агент подключается к игровому серверу (`/ws`)

1. Подключитесь по WebSocket к `ws://localhost:3000/ws`.
2. Отправьте приветствие с ключом из `AI_COMPANION_API_KEY`:
   ```json
   {
     "type": "ai:agent_hello",
     "name": "MyExternalBot",
     "apiKey": "your_secret_key_here"
   }
   ```
3. В ответ сервер пришлёт `{ "type": "ai:agent_ack", "ok": true }` и начнёт пересылать пакеты `ai:state`.
4. Отправляйте команды обратно в том же сокете через `ai:command`.

### Вариант B: Отдельный внешний Node.js WebSocket-сервер (`AI_COMPANION_WS_URL`)

1. Задайте в `.env`:
   ```env
   AI_COMPANION_API_KEY=your_secret_key_here
   AI_COMPANION_WS_URL=ws://127.0.0.1:8787
   ```
2. Сервер игры автоматически подключится к `ws://127.0.0.1:8787`, передав ключ в HTTP-заголовках `Authorization: Bearer <key>` и `x-api-key`.
3. На ваш внешний сервер будут приходить события `ai:state`, а в ответ ваш сервер отправляет `ai:command`.

> Если внешний ИИ не подключён или не прислал ответ в течение 650 мс, сервер автоматически подстраховывает компаньона встроенным тактическим ИИ по WebSocket.

---

## 5. Формат передаваемой телеметрии (`ai:state`)

```json
{
  "type": "ai:state",
  "sessionId": "ai-m1a2b3-x9z",
  "state": {
    "sessionId": "ai-m1a2b3-x9z",
    "timestamp": 1735200000000,
    "stageId": "volt_diva",
    "difficulty": "regular",
    "arena": {
      "width": 1280,
      "height": 720,
      "groundY": 605,
      "isPlane": false
    },
    "player": {
      "x": 260,
      "y": 605,
      "vx": 0,
      "vy": 0,
      "facing": 1,
      "onGround": true,
      "ducking": false,
      "hp": 3,
      "maxHp": 3,
      "exCharge": 120,
      "isGhost": false,
      "ghostX": 0,
      "ghostY": 0,
      "dashReady": true,
      "activeWeapon": "peashooter"
    },
    "companion": {
      "x": 216,
      "y": 605,
      "vx": 0,
      "vy": 0,
      "facing": 1,
      "onGround": true,
      "ducking": false,
      "hp": 3,
      "maxHp": 3,
      "exCharge": 0,
      "isGhost": false,
      "ghostX": 0,
      "ghostY": 0,
      "dashReady": true,
      "activeWeapon": "peashooter"
    },
    "boss": {
      "id": "volt_diva",
      "name": "Вольт-Дива",
      "x": 960,
      "y": 540,
      "hp": 840,
      "maxHp": 920,
      "hpPercent": 91.3,
      "phase": 1,
      "totalPhases": 3,
      "shootAnim": 0.4,
      "isAttacking": true,
      "isDead": false,
      "isPlane": false,
      "stateLabel": "attacking"
    },
    "attacks": [
      {
        "x": 740,
        "y": 560,
        "vx": -380,
        "vy": 0,
        "radius": 18,
        "kind": "orb",
        "parryable": false,
        "warnTimer": 0,
        "life": 2.4
      }
    ],
    "platforms": [
      { "x": 240, "y": 465, "w": 180, "h": 18 }
    ],
    "obstacles": [
      { "kind": "boss_body", "x": 885, "y": 455, "w": 150, "h": 170 }
    ]
  }
}
```

---

## 6. Формат команд ИИ (`ai:command`)

Поддерживаются следующие команды:
- `MOVE_LEFT` — движение влево
- `MOVE_RIGHT` — движение вправо
- `JUMP` — прыжок (и парирование розовых объектов/души игрока)
- `SHOOT` — стрельба (при наличии 100+ EX-заряда компаньон также может активировать EX-атаку)
- `DASH` — рывок (уклонение)
- `IDLE` — остановка

Пример ответа от внешнего ИИ:

```json
{
  "type": "ai:command",
  "sessionId": "ai-m1a2b3-x9z",
  "commands": ["MOVE_RIGHT", "JUMP", "SHOOT"],
  "aimY": -0.5,
  "durationMs": 200,
  "reason": "dodge_and_attack"
}
```

Также допускается одиночное поле `"command": "DASH"`. Сервер фильтрует все неизвестные команды.

---

## 7. Быстрый запуск примера внешнего Node.js сервера ИИ

В репозитории есть готовый пример `examples/ai-companion-server.mjs`:

### Режим 1: Подключение как внешний агент к запущенной игре
```bash
AI_COMPANION_API_KEY=your_secret_key_here node examples/ai-companion-server.mjs
```

### Режим 2: Запуск как отдельный внешний WebSocket-сервер (для `AI_COMPANION_WS_URL`)
```bash
AI_COMPANION_API_KEY=your_secret_key_here node examples/ai-companion-server.mjs --serve 8787
```
И в основном окружении игры укажите:
```env
AI_COMPANION_API_KEY=your_secret_key_here
AI_COMPANION_WS_URL=ws://127.0.0.1:8787
```
