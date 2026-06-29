// ==UserScript==
// @name         12306 车次点击助手
// @namespace    https://www.12306.cn/
// @version      2.0.0
// @description  在 12306 查询结果中发现目标车次后，点击一次可用的“预订”按钮
// @match        https://www.12306.cn/*
// @match        https://kyfw.12306.cn/*
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(() => {
  "use strict";

  const STORAGE_KEY = "12306-simple-click-helper-v2";
  const DANGEROUS_TEXT = ["提交订单", "确认订单", "支付", "登录", "验证码", "候补"];

  let config = loadConfig();
  let observer = null;
  let scanTimer = null;
  let panel = null;
  let status = "等待查询结果";
  let clickedButton = null;
  let scanning = false;

  function loadConfig() {
    const saved = GM_getValue(STORAGE_KEY, {});
    return {
      trains: normalizeTrains(saved.trains || ""),
      enabled: saved.enabled !== false
    };
  }

  function saveConfig() {
    GM_setValue(STORAGE_KEY, config);
  }

  function normalizeTrains(value) {
    return [...new Set(
      String(value)
        .toUpperCase()
        .split(/[\s,，、]+/)
        .map((item) => item.trim())
        .filter(Boolean)
    )];
  }

  function compactText(element) {
    return String(element?.innerText || element?.textContent || element?.value || "")
      .replace(/\s+/g, "")
      .trim();
  }

  function rowHasTrain(row, train) {
    const trainNumbers = compactText(row).toUpperCase().match(/[A-Z]\d{1,5}/g) || [];
    return trainNumbers.includes(train);
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.width > 0 &&
      rect.height > 0
    );
  }

  function isEnabled(element) {
    return !element.matches(":disabled, [disabled], [aria-disabled='true'], .disabled");
  }

  function findTarget() {
    if (!config.trains.length) return null;

    const rows = [
      ...document.querySelectorAll(
        "#queryLeftTable tr, tr[id^='ticket_'], [class*='train-list'] tr, [class*='ticket'] tr"
      )
    ].filter((row) => !row.closest("#simple-12306-helper") && isVisible(row));

    for (const train of config.trains) {
      const row = rows.find((item) => rowHasTrain(item, train));
      if (!row) continue;

      const button = [
        ...row.querySelectorAll("a, button, input[type='button'], [role='button']")
      ].find((item) => {
        const text = compactText(item);
        return (
          isVisible(item) &&
          isEnabled(item) &&
          text.includes("预订") &&
          !DANGEROUS_TEXT.some((word) => text.includes(word))
        );
      });

      if (button) return { train, button };
    }

    return null;
  }

  function scan() {
    if (scanning || !config.enabled) return;
    scanning = true;

    try {
      if (location.hostname === "www.12306.cn") {
        updateStatus("请进入车票查询页");
        return;
      }

      if (!config.trains.length) {
        updateStatus("请填写目标车次");
        return;
      }

      const target = findTarget();
      if (!target) {
        updateStatus(`等待 ${config.trains.join("、")} 出现`);
        return;
      }

      if (clickedButton === target.button) {
        updateStatus(`已点击 ${target.train}`);
        return;
      }

      clickedButton = target.button;
      target.button.classList.add("simple-12306-target");
      updateStatus(`正在点击 ${target.train}`);
      target.button.click();
      window.setTimeout(() => updateStatus(`已点击 ${target.train}`), 200);
    } finally {
      scanning = false;
    }
  }

  function updateStatus(nextStatus) {
    if (status === nextStatus) return;
    status = nextStatus;
    render();
  }

  function start() {
    stopWatchers();
    observer = new MutationObserver(() => scan());
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "disabled", "style"]
    });
    scanTimer = window.setInterval(scan, 500);
    scan();
  }

  function stopWatchers() {
    observer?.disconnect();
    observer = null;
    window.clearInterval(scanTimer);
    scanTimer = null;
  }

  function createPanel() {
    GM_addStyle(`
      #simple-12306-helper, #simple-12306-helper * { box-sizing: border-box; }
      #simple-12306-helper {
        position: fixed;
        z-index: 2147483646;
        top: 18px;
        right: 18px;
        width: 290px;
        padding: 14px;
        color: #202124;
        background: #fff;
        border: 1px solid #dfe1e5;
        border-radius: 10px;
        box-shadow: 0 8px 28px rgba(0, 0, 0, .16);
        font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
          "Microsoft YaHei", sans-serif;
      }
      #simple-12306-helper .simple-head {
        display: flex;
        align-items: center;
        margin-bottom: 10px;
      }
      #simple-12306-helper .simple-title {
        flex: 1;
        font-size: 15px;
        font-weight: 700;
      }
      #simple-12306-helper .simple-dot {
        width: 8px;
        height: 8px;
        margin-right: 8px;
        border-radius: 50%;
        background: #16a05d;
      }
      #simple-12306-helper[data-enabled="false"] .simple-dot { background: #9aa0a6; }
      #simple-12306-helper .simple-input {
        width: 100%;
        height: 38px;
        padding: 0 10px;
        border: 1px solid #c9cdd2;
        border-radius: 7px;
        outline: none;
        font: inherit;
        text-transform: uppercase;
      }
      #simple-12306-helper .simple-input:focus {
        border-color: #d71920;
        box-shadow: 0 0 0 3px rgba(215, 25, 32, .1);
      }
      #simple-12306-helper .simple-status {
        min-height: 31px;
        padding: 8px 1px 5px;
        color: #60646b;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #simple-12306-helper .simple-toggle {
        width: 100%;
        height: 38px;
        border: 0;
        border-radius: 7px;
        color: #fff;
        background: #d71920;
        font-family: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      #simple-12306-helper[data-enabled="false"] .simple-toggle { background: #168a4b; }
      .simple-12306-target {
        outline: 3px solid #d71920 !important;
        outline-offset: 2px !important;
      }
      @media (max-width: 480px) {
        #simple-12306-helper {
          top: 8px;
          right: 8px;
          width: calc(100vw - 16px);
        }
      }
    `);

    panel = document.createElement("section");
    panel.id = "simple-12306-helper";
    panel.setAttribute("aria-label", "12306车次点击助手");
    panel.innerHTML = `
      <div class="simple-head">
        <i class="simple-dot"></i>
        <strong class="simple-title">车次点击助手</strong>
      </div>
      <input
        class="simple-input"
        type="text"
        aria-label="目标车次"
        placeholder="输入车次，如 G1234"
        autocomplete="off"
      >
      <div class="simple-status" aria-live="polite"></div>
      <button class="simple-toggle" type="button"></button>
    `;

    document.body.appendChild(panel);

    const input = panel.querySelector(".simple-input");
    const toggle = panel.querySelector(".simple-toggle");
    input.value = config.trains.join(", ");

    input.addEventListener("input", () => {
      config.trains = normalizeTrains(input.value);
      clickedButton = null;
      saveConfig();
      scan();
      render();
    });

    toggle.addEventListener("click", () => {
      config.enabled = !config.enabled;
      clickedButton = null;
      saveConfig();
      updateStatus(config.enabled ? "已开启，等待目标车次" : "已停止");
      render();
      if (config.enabled) scan();
    });

    render();
  }

  function render() {
    if (!panel) return;
    panel.dataset.enabled = String(config.enabled);
    panel.querySelector(".simple-status").textContent = status;
    panel.querySelector(".simple-toggle").textContent = config.enabled ? "停止点击" : "开始点击";
  }

  function init() {
    if (!document.body || document.querySelector("#simple-12306-helper")) return;
    if (!config.enabled) status = "已停止";
    createPanel();
    start();
  }

  init();
})();
