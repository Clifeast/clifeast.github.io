(() => {
  const scriptElement = document.currentScript;
  const articlesDataPath = scriptElement?.dataset.articlesPath || "/data/articles.json";
  const latestLimit = Number(scriptElement?.dataset.latestLimit || 3);

  function createElement(tagName, className, textContent) {
    const element = document.createElement(tagName);

    if (className) {
      element.className = className;
    }

    if (textContent) {
      element.textContent = textContent;
    }

    return element;
  }

  function clear(element) {
    element.replaceChildren();
  }

  function renderLatestMessage(container, title, description, date = "") {
    clear(container);

    const card = createElement("article", "card post-card");

    if (date) {
      card.append(createElement("span", "post-card__date", date));
    }

    card.append(createElement("h3", "post-card__title", title));
    card.append(createElement("p", "post-card__description", description));
    container.append(card);
  }

  function renderListMessage(container, title, description) {
    clear(container);

    const card = createElement("article", "card article-card");
    const header = createElement("div", "article-card__header");

    header.append(createElement("h2", "article-card__title", title));
    card.append(header);
    card.append(createElement("p", "article-card__description", description));
    container.append(card);
  }

  function getCategory(article) {
    return article.category || "随笔";
  }

  function createCategoryTag(category) {
    const isTech = category === "技术";
    const tagClass = isTech
      ? "article-tag article-tag--tech"
      : "article-tag article-tag--essay";
    return createElement("span", tagClass, category);
  }

  function createLatestCard(post) {
    const category = getCategory(post);
    const card = createElement("article", "card post-card");
    const meta = createElement("div", "post-card__meta");
    const title = createElement("h3", "post-card__title", post.title);
    const footer = createElement("div", "post-card__footer");
    const link = createElement("a", "post-card__link", "阅读全文 →");

    link.href = post.link;

    meta.append(createCategoryTag(category), createElement("span", "post-card__date", post.date));
    card.append(meta, title);

    if (post.description) {
      card.append(createElement("p", "post-card__description", post.description));
    }

    footer.append(link);
    card.append(footer);
    return card;
  }

  function createArticleCard(article) {
    const category = getCategory(article);
    const isTech = category === "技术";
    const card = createElement("article", isTech ? "card article-card article-card--tech" : "card article-card");
    const header = createElement("div", "article-card__header");
    const metaGroup = createElement("div", "article-card__meta-group");
    const actions = createElement("div", "article-card__actions");
    const link = createElement("a", "article-read-btn", "阅读全文 →");

    card.dataset.category = category;
    link.href = article.link;

    header.append(createElement("h2", "article-card__title", article.title));
    metaGroup.append(createCategoryTag(category));
    metaGroup.append(createElement("span", "article-card__meta", article.date));
    header.append(metaGroup);
    actions.append(link);

    card.append(header);

    if (article.description) {
      card.append(createElement("p", "article-card__description", article.description));
    }

    card.append(actions);
    return card;
  }

  async function loadArticles() {
    const response = await fetch(articlesDataPath);

    if (!response.ok) {
      throw new Error(`Unable to load articles: ${response.status}`);
    }

    const articles = await response.json();

    if (!Array.isArray(articles)) {
      throw new Error("Articles data must be an array");
    }

    return articles;
  }

  function renderLatest(container, articles) {
    clear(container);

    if (articles.length === 0) {
      renderLatestMessage(container, "暂时还没有文章", "可以稍后再来看看。");
      return;
    }

    articles.slice(0, latestLimit).forEach((post) => {
      container.append(createLatestCard(post));
    });
  }

  function renderList(container, articles) {
    clear(container);

    if (articles.length === 0) {
      renderListMessage(container, "暂时没有文章", "当前标签下暂无内容，可以切换其他标签查看。");
      return;
    }

    articles.forEach((article) => {
      container.append(createArticleCard(article));
    });
  }

  function buildCategories(articles) {
    const preferredOrder = ["随笔", "技术"];
    const counts = new Map();

    articles.forEach((article) => {
      const category = getCategory(article);
      counts.set(category, (counts.get(category) || 0) + 1);
    });

    const ordered = preferredOrder.filter((name) => counts.has(name));
    counts.forEach((_, name) => {
      if (!ordered.includes(name)) {
        ordered.push(name);
      }
    });

    return [
      { label: "全部", value: "all", count: articles.length },
      ...ordered.map((name) => ({ label: name, value: name, count: counts.get(name) || 0 })),
    ];
  }

  function initListFilters(listContainer, filterContainer, articles) {
    if (!filterContainer) {
      renderList(listContainer, articles);
      return;
    }

    const categories = buildCategories(articles);
    const params = new URLSearchParams(window.location.search);
    const requestedCategory = params.get("category");
    let activeCategory = categories.some((item) => item.value === requestedCategory)
      ? requestedCategory
      : "all";

    function applyFilter(categoryValue) {
      activeCategory = categoryValue;
      const filtered =
        categoryValue === "all"
          ? articles
          : articles.filter((article) => getCategory(article) === categoryValue);

      renderList(listContainer, filtered);

      filterContainer.querySelectorAll(".filter-tab").forEach((button) => {
        const isActive = button.dataset.category === categoryValue;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
      });
    }

    clear(filterContainer);

    categories.forEach((item) => {
      const button = createElement(
        "button",
        item.value === "技术" ? "filter-tab filter-tab--tech" : "filter-tab",
      );
      button.type = "button";
      button.dataset.category = item.value;
      button.setAttribute("aria-pressed", String(item.value === activeCategory));

      const label = createElement("span", "filter-tab__label", item.label);
      const count = createElement("span", "filter-tab__count", String(item.count));
      button.append(label, count);

      button.addEventListener("click", () => {
        applyFilter(item.value);
      });

      filterContainer.append(button);
    });

    applyFilter(activeCategory);
  }

  async function initArticles() {
    const latestContainer = document.querySelector('[data-articles-view="latest"]');
    const listContainer = document.querySelector('[data-articles-view="list"]');
    const filterContainer = document.getElementById("article-filters");

    if (!latestContainer && !listContainer) {
      return;
    }

    try {
      const articles = await loadArticles();

      if (latestContainer) {
        renderLatest(latestContainer, articles);
      }

      if (listContainer) {
        initListFilters(listContainer, filterContainer, articles);
      }
    } catch (error) {
      console.error("加载文章失败：", error);

      if (latestContainer) {
        renderLatestMessage(latestContainer, "无法获取文章", "请检查本地服务器或稍后重试。", "出错了");
      }

      if (listContainer) {
        renderListMessage(listContainer, "无法获取文章", "请检查本地服务器或稍后重试。");
      }
    }
  }

  document.addEventListener("DOMContentLoaded", initArticles);
})();
