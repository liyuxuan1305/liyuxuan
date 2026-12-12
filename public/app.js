(() => {
  "use strict";
  const content = window.SITE_CONTENT;
  if (!content) return;
  const byId = (id) => document.getElementById(id);
  const setText = (id, value) => { byId(id).textContent = value; };
  const safeUrl = (value) => {
    if (!value) return null;
    try {
      const url = new URL(value, window.location.href);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  };
  document.querySelectorAll("[data-name]").forEach((el) => { el.textContent = content.name; });
  document.title = `${content.name} · 在这里，慢慢生长`;
  setText("intro", content.intro);
  setText("contact-text", content.contact);
  setText("year", new Date().getFullYear());
  byId("about-text").replaceChildren(...content.about.map((text) => {
    const p = document.createElement("p"); p.textContent = text; return p;
  }));
  byId("interests").replaceChildren(...content.interests.map((text) => {
    const span = document.createElement("span"); span.textContent = text; return span;
  }));
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.email)) {
    byId("email-link").href = `mailto:${content.email}`;
    byId("email-link").hidden = false;
    byId("copy-link").hidden = true;
  }
  if (content.icp.trim()) {
    setText("icp-link", content.icp);
    byId("icp-link").hidden = false;
  }
  if (content.police?.text && safeUrl(content.police.url)) {
    setText("police-link", content.police.text);
    byId("police-link").href = safeUrl(content.police.url);
    byId("police-link").hidden = false;
  }
  const menuButton = document.querySelector(".menu-button");
  const closeMenu = () => { byId("navigation").classList.remove("is-open"); menuButton.setAttribute("aria-expanded", "false"); };
  menuButton.addEventListener("click", () => {
    const open = byId("navigation").classList.toggle("is-open");
    menuButton.setAttribute("aria-expanded", String(open));
  });
  document.querySelectorAll("#navigation a").forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMenu(); });
  const dialog = byId("project-dialog");
  let lastProjectButton;
  const openProject = (project, button) => {
    lastProjectButton = button;
    setText("dialog-title", project.title);
    setText("dialog-category", `${project.label} / ${project.sample ? "示例作品" : "作品详情"}`);
    setText("dialog-description", project.description);
    setText("dialog-note", project.sample ? "此内容用于展示版式，不代表站主的真实项目或经历。" : "谢谢你花时间了解这个作品。");
    const url = safeUrl(project.url);
    byId("project-link").hidden = !url;
    byId("project-link").removeAttribute("href");
    if (url) byId("project-link").href = url;
    dialog.showModal();
    document.body.classList.add("dialog-open");
  };
  const render = (filter = "all") => {
    const projects = content.projects.filter((project) => filter === "all" || project.category === filter);
    byId("projects").replaceChildren(...projects.map((project) => {
      const card = document.createElement("article"); card.className = "project-card";
      const button = document.createElement("button"); button.className = "project-open"; button.type = "button";
      button.setAttribute("aria-label", `查看${project.sample ? "示例作品" : "作品"}：${project.title}`);
      const art = document.createElement("div");
      const artType = ["form", "landscape", "play"].includes(project.art) ? project.art : "form";
      art.className = `project-visual ${artType}`;
      art.setAttribute("aria-hidden", "true");
      for (const type of ["a", "b", "c"]) { const shape = document.createElement("span"); shape.className = `shape-${type}`; art.append(shape); }
      const word = document.createElement("span"); word.className = "visual-word";
      word.textContent = { form: "less, but more.", landscape: "ordinary days", play: "what if?" }[artType]; art.append(word);
      if (safeUrl(project.image)) {
        const img = document.createElement("img"); img.src = safeUrl(project.image); img.alt = ""; img.className = "project-image"; img.loading = "lazy"; art.append(img);
      }
      if (project.sample) { const badge = document.createElement("span"); badge.className = "sample-badge"; badge.textContent = "示例作品"; art.append(badge); }
      const meta = document.createElement("div"); meta.className = "project-meta";
      const label = document.createElement("span"); label.textContent = project.label;
      meta.append(label);
      const title = document.createElement("h3"); title.textContent = project.title;
      const subtitle = document.createElement("p"); subtitle.textContent = project.subtitle;
      button.append(art, meta, title, subtitle); card.append(button);
      button.addEventListener("click", () => openProject(project, button));
      return card;
    }));
    setText("filter-status", `已显示 ${projects.length} 个作品`);
  };
  const allButton = document.querySelector('[data-filter="all"] span');
  allButton.textContent = String(content.projects.length).padStart(2, "0");
  const sampleNote = document.querySelector(".sample-note");
  sampleNote.hidden = !content.projects.some((project) => project.sample);
  sampleNote.textContent = "标注“示例作品”的内容为版式演示";
  document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("[data-filter]").forEach((el) => el.setAttribute("aria-pressed", String(el === button)));
    render(button.dataset.filter);
  }));
  const closeDialog = () => dialog.close();
  document.querySelector(".dialog-close").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) closeDialog();
  });
  dialog.addEventListener("close", () => { document.body.classList.remove("dialog-open"); lastProjectButton?.focus(); });
  byId("copy-link").addEventListener("click", async () => {
    const url = "https://ninaiseri.asia/";
    try {
      await navigator.clipboard.writeText(url);
      setText("copy-status", "小站地址已复制，期待下次见。");
    } catch { setText("copy-status", `可以手动复制这个地址：${url}`); }
  });
  render();
})();
