// Classic script, deliberately parsed before the modules in each Toy frame.
// Never patch the host page. Only fill missing APIs in this document.
(function () {
  'use strict';
  // WebViews without dynamic viewport units still have a visual viewport
  // or an iframe height. The CSS adapter uses this for custom properties as
  // well as ordinary declarations, so one missing unit cannot collapse UI.
  var root = document.documentElement;
  if (root && root.style && !(window.CSS && window.CSS.supports && window.CSS.supports('height','1dvh'))) {
    var viewport = window.visualViewport;
    function fitHeight() {
      var h = viewport && viewport.height || window.innerHeight;
      if (h > 0) root.style.setProperty('--toy-vh', (h / 100) + 'px');
    }
    fitHeight();
    window.addEventListener('resize', fitHeight);
    if (viewport) viewport.addEventListener('resize', fitHeight);
  }
  function fill(target, key, fn) {
    if (target && !target[key]) Object.defineProperty(target, key, {
      value: fn, writable: true, configurable: true
    });
  }
  fill(Object, 'hasOwn', function (obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  });
  function at(i) {
    i = Math.trunc(Number(i)) || 0;
    if (i < 0) i += this.length;
    if (i >= 0 && i < this.length) return this[i];
  }
  fill(Array.prototype, 'at', at);
  fill(String.prototype, 'at', at);
  if (window.AbortSignal) fill(AbortSignal.prototype, 'throwIfAborted', function () {
    if (this.aborted) throw this.reason || new DOMException('已取消', 'AbortError');
  });

  var child = /\/(private|portal-tools)\.html$/.test(location.pathname);
  var stopped = false;
  function finish() {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener('error', failed, true);
    window.removeEventListener('toy-started', finish);
  }
  function show(message, slow) {
    if (stopped) return;
    if (child) {
      if (!slow && window.parent !== window) {
        window.parent.postMessage({channel:'duskrain.portal',type:'failure',message:message},location.origin);
        finish();
      }
      return;
    }
    var item = document.querySelector('#arena > p');
    if (!item) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { show(message, slow); }, {once:true});
      }
      return;
    }
    item.textContent = message + ' ';
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = '重新加载';
    button.style.cssText = 'padding:8px 16px;background:#ffda95;color:#19232d;border:0;border-radius:6px;cursor:pointer';
    button.onclick = function () { location.reload(); };
    item.appendChild(button);
    if (!slow) finish();
  }
  function failed(e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-toy-optional')) return;
    if (e.target && e.target.tagName === 'SCRIPT' ||
        e.error && (e.error.name === 'SyntaxError' || e.error.name === 'ReferenceError' || e.error.name === 'TypeError')) {
      show('启动文件未能加载（T03）。请重试，若仍失败请更新浏览器或哔哩哔哩客户端。');
    }
  }
  window.addEventListener('error', failed, true);
  window.addEventListener('toy-started', finish);
  window.addEventListener('pagehide', finish, {once:true});
  window.addEventListener('toy-start-failed', function () { show('大厅加载失败（T03）。请检查网络后重试。'); }, {once:true});
  var timer = setTimeout(function () {
    show('大厅加载较慢（T03）。可以继续等待，或重新加载。', true);
  }, 18000);
})();
