#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const BASE_URL = process.env.BASE_URL || "http://localhost:8000";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR || "/private/tmp/clifeast-playwright";

function pageURL(pathname) {
  return new URL(pathname, BASE_URL).toString();
}

async function getBrokenImages(page) {
  return page.$$eval("img", (images) =>
    images
      .filter((image) => !image.complete || image.naturalWidth === 0)
      .map((image) => image.currentSrc || image.src || image.alt),
  );
}

async function loadLazyImages(page) {
  await page.evaluate(async () => {
    const delay = (milliseconds) =>
      new Promise((resolve) => {
        window.setTimeout(resolve, milliseconds);
      });

    const scrollStep = Math.max(window.innerHeight, 600);
    const maxScrollY = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);

    for (let scrollY = 0; scrollY <= maxScrollY; scrollY += scrollStep) {
      window.scrollTo(0, scrollY);
      await delay(80);
    }

    window.scrollTo(0, 0);
  });

  await page.waitForLoadState("networkidle");
}

async function visit(page, name, pathname, screenshotName) {
  await page.goto(pageURL(pathname), { waitUntil: "networkidle" });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, screenshotName),
    fullPage: false,
  });
  await loadLazyImages(page);

  return {
    name,
    url: page.url(),
    title: await page.title(),
    brokenImages: await getBrokenImages(page),
  };
}

async function main() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: {
      width: 1280,
      height: 900,
    },
  });

  const consoleIssues = [];
  const failedResponses = [];

  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) {
      consoleIssues.push(`${message.type()}: ${message.text()}`);
    }
  });

  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  const home = await visit(page, "home", "/", "home.png");
  home.navCTA = await page.locator(".nav-cta").innerText();
  home.hasAbout = (await page.locator("#about").count()) > 0;
  home.hasLatest = (await page.locator("#latest").count()) > 0;
  home.hasContact = (await page.locator("#contact").count()) > 0;
  home.fitsSingleScreen = await page.evaluate(
    () => document.documentElement.scrollHeight <= window.innerHeight,
  );
  home.scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  home.viewportHeight = await page.evaluate(() => window.innerHeight);

  await page.setViewportSize({ width: 1280, height: 720 });
  home.fitsSingleScreen720 = await page.evaluate(
    () => document.documentElement.scrollHeight <= window.innerHeight,
  );
  home.scrollHeight720 = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 1280, height: 900 });

  const articleList = await visit(page, "article list", "/articles/", "articles.png");
  articleList.articleCards = await page.locator(".article-feed .article-card").count();
  articleList.filterTabs = await page.locator("#article-filters .filter-tab").allInnerTexts();
  articleList.navCTA = await page.locator(".nav-cta").innerText();
  await page.locator('#article-filters .filter-tab[data-category="技术"]').click();
  articleList.techCount = await page.locator(".article-feed .article-card").count();
  await page.locator('#article-filters .filter-tab[data-category="随笔"]').click();
  articleList.essayCount = await page.locator(".article-feed .article-card").count();
  await page.locator('#article-filters .filter-tab[data-category="all"]').click();

  const digest = await visit(page, "digest", "/digest/", "digest.png");
  digest.sectionCount = await page.locator(".digest-section").count();
  digest.paperCards = await page.locator(".paper-card").count();

  const tcs = await visit(page, "tcs-future", "/articles/tcs-future.html", "tcs-future.png");
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "tcs-future-full.png"),
    fullPage: true,
  });
  tcs.subtitle = await page.locator(".article-subtitle").innerText();
  tcs.subtitleAlign = await page.locator(".article-subtitle").evaluate((el) => getComputedStyle(el).textAlign);
  tcs.bodyFont = await page.locator(".article-body p").first().evaluate((el) => getComputedStyle(el).fontFamily);
  tcs.noteStyle = await page.locator(".article-note").evaluate((el) => ({
    fontStyle: getComputedStyle(el).fontStyle,
    opacity: getComputedStyle(el).opacity,
  }));

  const dongbei = await visit(page, "dongbei", "/articles/dongbei.html", "dongbei.png");
  dongbei.imageCount = await page.locator(".article-body img").count();
  dongbei.sectionCount = await page.locator(".article-body h2").count();

  const qingcai = await visit(page, "qingcai", "/articles/qingcai.html", "qingcai.png");
  qingcai.paragraphCount = await page.locator(".article-body p").count();

  const mobilePage = await browser.newPage({
    viewport: {
      width: 390,
      height: 844,
    },
    isMobile: true,
  });
  mobilePage.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) {
      consoleIssues.push(`mobile ${message.type()}: ${message.text()}`);
    }
  });
  mobilePage.on("response", (response) => {
    if (response.status() >= 400) {
      failedResponses.push(`${response.status()} ${response.url()}`);
    }
  });
  await mobilePage.goto(pageURL("/digest/"), { waitUntil: "networkidle" });
  const mobileDigest = {
    name: "digest mobile navigation",
    url: mobilePage.url(),
    title: await mobilePage.title(),
    brokenImages: await getBrokenImages(mobilePage),
    compactBrand: await mobilePage.locator(".brand-name--compact").innerText(),
    appleTouchIcon: await mobilePage.locator('link[rel="apple-touch-icon"]').getAttribute("href"),
    desktopNavVisible: await mobilePage.locator(".site-nav").isVisible(),
    menuButtonVisible: await mobilePage.locator(".site-menu-toggle").isVisible(),
    pickerLabel: await mobilePage.locator("#digest-picker-trigger").innerText(),
  };
  await mobilePage.locator(".site-menu-toggle").click();
  await mobilePage.waitForTimeout(300);
  mobileDigest.drawerOpen = await mobilePage.locator(".site-menu-drawer").getAttribute("aria-hidden") === "false";
  mobileDigest.drawerLinks = await mobilePage.locator(".site-menu-drawer__links a").allInnerTexts();
  await mobilePage.screenshot({
    path: path.join(SCREENSHOT_DIR, "digest-mobile-menu.png"),
    fullPage: false,
  });
  await mobilePage.locator(".site-menu-close").click();
  mobileDigest.drawerClosed = await mobilePage.locator(".site-menu-drawer").getAttribute("aria-hidden") === "true";

  await browser.close();

  const result = {
    baseURL: BASE_URL,
    screenshots: SCREENSHOT_DIR,
    pages: [home, articleList, digest, tcs, dongbei, qingcai, mobileDigest],
    failedResponses,
    consoleIssues,
  };

  console.log(JSON.stringify(result, null, 2));

  const brokenImages = result.pages.flatMap((sitePage) =>
    sitePage.brokenImages.map((image) => `${sitePage.name}: ${image}`),
  );

  if (failedResponses.length > 0 || consoleIssues.length > 0 || brokenImages.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
