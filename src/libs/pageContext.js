import { truncateWords } from "./utils";
import { APP_LCNAME, APP_CONSTS } from "../config";

// 缓存
let cachedContext = null;
let cachedUrl = null;

// 内置忽略选择器（避免循环引用 Translator）
const KISS_IGNORE_SELECTOR = `.${APP_LCNAME}-wrapper, .kiss-caption-container, .kiss-subtitle-controls, #kiss-youtube-subtitle-list-container,
  #${APP_CONSTS.fabID}, .${APP_CONSTS.fabID}_warpper,
  #${APP_CONSTS.boxID}, .${APP_CONSTS.boxID}_warpper,
  #${APP_CONSTS.popupID}, .${APP_CONSTS.popupID}_warpper`;

const BUILTIN_IGNORE_SELECTOR = `address, area, audio, br, canvas, 
  data, datalist, embed, head, iframe, input, noscript, map, 
  object, option, param, picture, progress, 
  select, script, style, track, textarea, template, 
  video, wbr, .notranslate, [contenteditable='true'], [translate='no']`;

/**
 * 清洗文本，移除多余空白
 * @param {string} text
 * @returns {string}
 */
const cleanText = (text) => {
  if (!text) return "";
  return text.trim().replace(/\s+/g, " ");
};

/**
 * 判断元素是否可见
 * @param {Element} el
 * @returns {boolean}
 */
const isVisible = (el) => {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  return (
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.opacity !== "0"
  );
};

/**
 * 获取页面标题
 * @returns {string}
 */
const getTitle = () => {
  try {
    return cleanText(document.title);
  } catch {
    return "";
  }
};

/**
 * 获取 meta description
 * @returns {string}
 */
const getMetaDescription = () => {
  try {
    const meta =
      document.querySelector('meta[name="description"]') ||
      document.querySelector('meta[property="og:description"]');
    return cleanText(meta?.getAttribute("content") || "");
  } catch {
    return "";
  }
};

/**
 * 获取所有标题文本 (h1-h3)
 * @param {number} maxChars
 * @returns {string}
 */
const getHeadings = (maxChars = 500) => {
  try {
    const headings = [];
    const els = document.querySelectorAll("h1, h2, h3");
    let totalLen = 0;

    for (const el of els) {
      if (!isVisible(el)) continue;
      const text = cleanText(el.textContent);
      if (!text) continue;

      if (totalLen + text.length > maxChars) break;
      headings.push(text);
      totalLen += text.length;
    }

    return headings.join(" | ");
  } catch {
    return "";
  }
};

/**
 * 获取主要内容区域的文本
 * @param {number} maxChars
 * @returns {string}
 */
const getMainContent = (maxChars = 2000) => {
  try {
    // 优先从 main/article 获取
    let container =
      document.querySelector("main") ||
      document.querySelector("article") ||
      document.querySelector('[role="main"]') ||
      document.querySelector(".content") ||
      document.querySelector("#content") ||
      document.body;

    if (!container) return "";

    // 构建忽略选择器
    const ignoreSelector = `${KISS_IGNORE_SELECTOR}, ${BUILTIN_IGNORE_SELECTOR}, nav, aside, footer, header, .sidebar, .nav, .menu, .comment, .comments, .ad, .advertisement, form, button, input, textarea, select`;

    // 克隆节点以避免修改原 DOM
    const clone = container.cloneNode(true);

    // 移除需要忽略的元素
    try {
      clone.querySelectorAll(ignoreSelector).forEach((el) => el.remove());
    } catch {
      // 选择器可能无效，忽略
    }

    // 提取文本
    const text = cleanText(clone.textContent);
    return text.slice(0, maxChars);
  } catch {
    return "";
  }
};

/**
 * 提取页面语境
 * @param {Object} options
 * @param {number} options.maxChars - 最大字符数
 * @param {boolean} options.useCache - 是否使用缓存
 * @returns {{ text: string, meta: { title: string, url: string } }}
 */
export const extractPageContext = ({
  maxChars = 3000,
  useCache = true,
} = {}) => {
  try {
    const currentUrl = window.location.href;

    // 使用缓存
    if (useCache && cachedContext && cachedUrl === currentUrl) {
      // 如果缓存的长度足够，直接返回截断后的
      if (cachedContext.fullText.length >= maxChars) {
        return {
          text: cachedContext.fullText.slice(0, maxChars),
          meta: cachedContext.meta,
        };
      }
    }

    const title = getTitle();
    const description = getMetaDescription();
    const headings = getHeadings(500);

    // 计算剩余可用字符数给主体内容
    const usedChars =
      (title ? title.length + 10 : 0) +
      (description ? description.length + 15 : 0) +
      (headings ? headings.length + 12 : 0);
    const mainContentMaxChars = Math.max(maxChars - usedChars, 500);
    const mainContent = getMainContent(mainContentMaxChars);

    // 组装完整语境文本
    const parts = [];
    if (title) parts.push(`[Title] ${title}`);
    if (description) parts.push(`[Description] ${description}`);
    if (headings) parts.push(`[Headings] ${headings}`);
    if (mainContent) parts.push(`[Content] ${mainContent}`);

    const fullText = parts.join("\n");

    // 更新缓存
    cachedUrl = currentUrl;
    cachedContext = {
      fullText,
      meta: { title, url: currentUrl },
    };

    return {
      text: fullText.slice(0, maxChars),
      meta: { title, url: currentUrl },
    };
  } catch {
    return {
      text: "",
      meta: { title: "", url: "" },
    };
  }
};

/**
 * 清除页面语境缓存
 */
export const clearPageContextCache = () => {
  cachedContext = null;
  cachedUrl = null;
};

/**
 * 生成页面语境的 system 消息
 * @param {string} contextText - 页面语境文本
 * @param {string} customPrompt - 自定义提示语（可选）
 * @returns {string}
 */
export const genPageContextPrompt = (contextText, customPrompt = "") => {
  if (!contextText) return "";

  const defaultPrompt = `The following is the context of the current webpage. Use this context to better understand the meaning and produce more accurate translations that fit the page's topic and terminology:`;

  const prompt = customPrompt || defaultPrompt;

  return `${prompt}\n\n${contextText}`;
};
