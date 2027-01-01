const BOT_API = "https://tapi.bale.ai/bot";
const CHANNEL_ID = "@WORLDEVENTS";

const CHANNEL_LINK = "https://ble.ir/WORLDEVENTS";
const WEBSITE_LINK = "https://worldwide2037.github.io/WorldEventsNews/";
const DISCUSSION_LINK = "https://ble.ir/join/GhFHsKMmef";

const STATE_KEY = "WORLD_EVENTS_NEWS_STATE";
const MAX_QUEUE = 500;
const MAX_SEEN = 10000;

const NEWS_SOURCES = [
  ["ایرنا", "https://www.irna.ir/rss"],
  ["ایسنا", "https://www.isna.ir/rss"],
  ["مهر", "https://www.mehrnews.com/rss"],
  ["ایلنا", "https://www.ilna.ir/feeds/"],
  ["باشگاه خبرنگاران جوان", "https://www.yjc.ir/fa/rss/allnews"],
  ["خبرآنلاین", "https://www.khabaronline.ir/rss"],
  ["تابناک", "https://www.tabnak.ir/fa/rss/allnews"],
  ["همشهری آنلاین", "https://www.hamshahrionline.ir/rss"],
  ["انتخاب", "https://www.entekhab.ir/fa/rss/allnews"],
  ["عصر ایران", "https://www.asriran.com/fa/rss/allnews"],
  ["میزان", "https://www.mizanonline.ir/fa/rss/allnews"],
  ["خبرگزاری دانشجو", "https://snn.ir/fa/rss/allnews"],
  ["آنا", "https://ana.ir/fa/rss/allnews"],
  ["ایمنا", "https://www.imna.ir/rss"],
  ["زومیت", "https://www.zoomit.ir/feed/"],
  ["دنیای اقتصاد", "https://donya-e-eqtesad.com/feeds"],
  ["خبر ورزشی", "https://www.khabarvarzeshi.com/rss"],
  ["فرارو", "https://fararu.com/feeds"],
  ["گجت نیوز", "https://gadgetnews.net/feed/"],
  ["اقتصاد آنلاین", "https://www.eghtesadonline.com/fa/updates/allnews"],
  ["اقتصادنیوز", "https://www.eghtesadnews.com/feeds/"],
  ["بی‌بی‌سی فارسی", "https://feeds.bbci.co.uk/persian/rss.xml"],
  ["دویچه‌وله فارسی", "https://rss.dw.com/syndication/feeds/dwworld.per.xml"],
  ["تسنیم", "https://www.tasnimnews.com/fa/rss/feed/0/8/0/%D9%85%D9%87%D9%85%D8%AA%D8%B1%DB%8C%D9%86-%D8%A7%D8%AE%D8%A8%D8%A7%D8%B1-%D8%AA%D8%B3%D9%86%DB%8C%D9%85"],
  ["مشرق نیوز", "https://www.mashreghnews.ir/rss"],
  ["شفاف‌نیوز", "https://fa.shafaqna.com/feed/"],
  ["دیجیاتو", "https://digiato.com/feed"],
  ["تکراتو", "https://techrato.com/feed/"],
  ["رویداد۲۴", "https://www.rouydad24.ir/fa/rss/allnews"],
  ["بورس نیوز", "https://www.boursenews.ir/fa/rss/allnews"]
];

function newsChannelKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "🌐 وب‌سایت\nرسمی", url: WEBSITE_LINK, style: "primary" },
        { text: "📢 عضویت در\nکانال", url: CHANNEL_LINK, style: "success" }
      ],
      [
        { text: "💬 گفت‌وگو درباره این خبر", url: DISCUSSION_LINK, style: "danger" }
      ]
    ]
  };
}

async function callBale(env, method, data) {
  if (!env.BOT_TOKEN) throw new Error("BOT_TOKEN تنظیم نشده است.");
  const response = await fetch(`${BOT_API}${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok || result.ok === false) {
    throw new Error(`Bale API ${method}: ${JSON.stringify(result)}`);
  }
  return result;
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");
}

function cleanText(value) {
  return decodeHtml(value)
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getTag(xml, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp("<(?:[\\w.-]+:)?"+escaped+"\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?"+escaped+"\\s*>", "i");
  const match = xml.match(regex);
  return match ? match[1] : "";
}

function getAtomLink(xml) {
  const match = xml.match(/<(?:[\w.-]+:)?link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return match ? decodeHtml(match[1]) : "";
}

async function makeHash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function readFeed(source, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 WORLD-EVENTS-News-Bot",
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"
      },
      signal: controller.signal,
      redirect: "follow"
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await response.text();
    clearTimeout(timer);
    if (!/<(?:[\w.-]+:)?(?:rss|feed|rdf|channel|item|entry)\b/i.test(xml)) {
      throw new Error("پاسخ منبع قالب RSS/Atom معتبر ندارد.");
    }
    let entries = [...xml.matchAll(/<(?:[\w.-]+:)?item\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?item\s*>/gi)].map(x => x[0]);
    if (!entries.length) {
      entries = [...xml.matchAll(/<(?:[\w.-]+:)?entry\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?entry\s*>/gi)].map(x => x[0]);
    }
    if (!entries.length) throw new Error("RSS پاسخ داد اما هیچ item/entry نداشت.");
    const result = [];
    for (const entry of entries.slice(0, 60)) {
      const title = cleanText(getTag(entry, "title"));
      let link = decodeHtml(getTag(entry, "link")).trim();
      if (!/^https?:\/\//i.test(link)) link = getAtomLink(entry);
      if (!link) {
        const guid = decodeHtml(getTag(entry, "guid")).trim();
        if (/^https?:\/\//i.test(guid)) link = guid;
      }
      const description = cleanText(
        getTag(entry, "description") || getTag(entry, "summary") || getTag(entry, "content")
      );
      if (!title || !link) continue;
      if (!/[\u0600-\u06FF]/.test(title)) continue;
      result.push({
        title: title.slice(0, 250),
        description: description.slice(0, 450),
        link,
        source,
        key: await makeHash(link)
      });
    }
    return result;
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
}

function makeNewsText(item) {
  const title = item.title.trim();
  let desc = item.description.trim();
  desc = desc.replace(/^[^،\n]{1,45}?\s*[-–—]\s*/, "");
  desc = desc.replace(/منبع\s*:\s*[^\n]+/g, "").trim();
  let text = "📰 " + title;
  if (desc && desc !== title) text += "\n\n" + desc;
  text += "\n\nرویداد های جهان\n@WORLDEVENTS";
  return text;
}

async function publishChannelNews(env, item) {
  return callBale(env, "sendMessage", {
    chat_id: CHANNEL_ID,
    text: makeNewsText(item),
    reply_markup: newsChannelKeyboard()
  });
}

async function loadState(env) {
  const data = await env.NEWS_KV.get(STATE_KEY, "json");
  return {
    queue: Array.isArray(data?.queue) ? data.queue : [],
    seen: Array.isArray(data?.seen) ? data.seen : []
  };
}

async function saveState(env, state) {
  state.queue = state.queue.slice(-MAX_QUEUE);
  state.seen = state.seen.slice(-MAX_SEEN);
  await env.NEWS_KV.put(STATE_KEY, JSON.stringify(state));
}

async function runNewsWorker(env) {
  if (!env.NEWS_KV) throw new Error("Binding به نام NEWS_KV تنظیم نشده است.");
  if (!env.BOT_TOKEN) throw new Error("Secret با نام BOT_TOKEN تنظیم نشده است.");

  const startedAt = Date.now();
  const state = await loadState(env);
  const seenSet = new Set(state.seen);
  const queuedSet = new Set(state.queue.map(item => item.key));
  const results = await Promise.allSettled(
    NEWS_SOURCES.map(([source, url]) => readFeed(source, url))
  );

  let added = 0;
  let successfulFeeds = 0;
  const feedErrors = [];
  const feedStats = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const source = NEWS_SOURCES[i][0];

    if (result.status === "rejected") {
      const message = String(result.reason).slice(0, 180);
      feedErrors.push({ source, error: message });
      console.error("FEED ERROR:", source, message);
      continue;
    }

    successfulFeeds++;
    feedStats.push({ source, items: result.value.length });
    for (const item of result.value) {
      if (seenSet.has(item.key) || queuedSet.has(item.key)) continue;
      state.queue.push(item);
      queuedSet.add(item.key);
      added++;
    }
  }

  state.queue = state.queue.slice(-MAX_QUEUE);
  const MAX_PUBLISH_PER_RUN = 2;
  const PUBLISH_DELAY_MS = 1200;
  const publishedTitles = [];
  const publishErrors = [];

  for (let i = 0; i < MAX_PUBLISH_PER_RUN && state.queue.length > 0; i++) {
    const item = state.queue[0];
    try {
      await publishChannelNews(env, item);
      state.queue.shift();
      state.seen.push(item.key);
      publishedTitles.push(item.title.slice(0, 120));
      console.log("PUBLISHED:", item.title.slice(0, 120));
      if (i + 1 < MAX_PUBLISH_PER_RUN && state.queue.length > 0) {
        await new Promise(resolve => setTimeout(resolve, PUBLISH_DELAY_MS));
      }
    } catch (error) {
      const message = String(error).slice(0, 240);
      publishErrors.push(message);
      console.error("PUBLISH ERROR:", message);
      break;
    }
  }

  const published = publishedTitles.length > 0;
  const publishedTitle = publishedTitles[0] || null;

  await saveState(env, state);

  const report = {
    ok: true,
    feedsTotal: NEWS_SOURCES.length,
    feedsSuccessful: successfulFeeds,
    feedsFailed: feedErrors.length,
    feedItems: feedStats.reduce((sum, feed) => sum + feed.items, 0),
    feedStats,
    newItemsQueued: added,
    queueRemaining: state.queue.length,
    published,
    publishedCount: publishedTitles.length,
    publishedTitles,
    publishedTitle,
    publishErrors,
    durationMs: Date.now() - startedAt,
    feedErrors: feedErrors.slice(0, 10)
  };

  console.log("RUN REPORT:", JSON.stringify(report));
  return report;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "WORLD EVENTS NEWS WORKER",
        status: "active",
        channel: CHANNEL_ID
      });
    }

    if (url.pathname === "/run") {
      try {
        const report = await runNewsWorker(env);
        return Response.json(report, { status: 200 });
      } catch (error) {
        console.error("MANUAL RUN FAILED:", String(error));
        return Response.json({
          ok: false,
          error: String(error).slice(0, 300)
        }, { status: 500 });
      }
    }

    return new Response("Not Found", { status: 404 });
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      runNewsWorker(env).catch(error => {
        console.error("SCHEDULED RUN FAILED:", String(error));
      })
    );
  }
};
