/*!
 * review-notes.js — 리포트 검토용 인라인 코멘트 도구
 *
 * 페이지 본문에서 텍스트를 드래그하면 선택 옆에 작은 '코멘트' 버튼이 뜨고, 그 버튼을
 * 눌러야 입력창이 열린다(드래그만으로는 아무 것도 뜨지 않으므로 복사 등 다른 목적의
 * 선택을 방해하지 않는다). 우측 하단 패널에서 목록 확인·개별/전체 삭제·코멘트 복사를
 * 할 수 있다.
 * CSS 를 스스로 주입하므로 이 파일 하나만 붙이면 어떤 HTML 에서도 동작한다.
 *
 *   <script src="assets/review-notes.js" defer></script>
 *
 * 남긴 내용은 localStorage 에 페이지 경로별로 저장되어 새로고침해도 남는다.
 * 위치는 '본문에서 그 문구가 몇 번째로 나오는지'로 기억하므로, 본문이 바뀌면
 * 해당 코멘트는 하이라이트 없이 목록에만 남는다.
 */
(function () {
  'use strict';
  if (window.__reviewNotesLoaded) return;
  window.__reviewNotesLoaded = true;

  // 영어가 기본이고, VS Code 표시 언어(없으면 브라우저 언어)가 한국어일 때만 한국어로 보여 준다.
  var KO = /^ko\b/i.test(navigator.language || '');
  function t(ko, en) { return KO ? ko : en; }

  var CSS = `  /* 하이라이트 색은 변수로 두고, 다크 테마에서는 반투명 색으로 바꿔 흰 글자가 묻히지 않게 한다. */
  body {
    --rp-note-bg: #e8e3d3; --rp-note-bg-hover: #dcd5bd; --rp-note-line: #b8ae93;
    --rp-hl-bg: #fff59d; --rp-hl-bg-hover: #ffee80; --rp-hl-line: #e6d34d;
    --rp-flash-bg: #ffe58a; --rp-dot-ring: #fff;
  }
  body.vscode-dark, body.vscode-high-contrast:not(.vscode-high-contrast-light) {
    --rp-note-bg: rgba(200, 190, 160, .22); --rp-note-bg-hover: rgba(200, 190, 160, .34); --rp-note-line: #a89d7c;
    --rp-hl-bg: rgba(255, 230, 80, .26); --rp-hl-bg-hover: rgba(255, 230, 80, .38); --rp-hl-line: #c9b43a;
    --rp-flash-bg: rgba(255, 210, 60, .55); --rp-dot-ring: #1e1e1e;
  }
  mark[data-note-id] { background: var(--rp-note-bg) !important; box-shadow: inset 0 -2px 0 var(--rp-note-line); cursor: pointer; color: inherit; }
  mark[data-note-id]:hover { background: var(--rp-note-bg-hover) !important; }
  mark[data-note-id].rp-flash { animation: rp-flash-anim 1s ease; }
  @keyframes rp-flash-anim {
    0%, 100% { background: var(--rp-note-bg); }
    30% { background: var(--rp-flash-bg); }
  }
  mark[data-hl-id] { background: var(--rp-hl-bg) !important; box-shadow: inset 0 -2px 0 var(--rp-hl-line); cursor: pointer; color: inherit; position: relative; }
  mark[data-hl-id]:hover { background: var(--rp-hl-bg-hover) !important; }
  mark[data-hl-id].rp-flash { animation: rp-flash-anim 1s ease; }
  mark[data-hl-id][data-hl-memo]::after { content: ''; position: absolute; top: -3px; right: -1px;
    width: 6px; height: 6px; border-radius: 50%; background: #d97706; box-shadow: 0 0 0 1px var(--rp-dot-ring); }

  /* 코멘트 패널 — 머리말과 버튼이 한 장의 카드로 보이도록 묶는다. */
  /* 평소엔 반투명하게 비켜 있다가, 마우스를 올리면 또렷해진다. */
  #reviewPanel { position: fixed; bottom: 16px; right: 16px; z-index: 9999;
    width: 230px; max-height: 55vh; display: flex; flex-direction: column;
    border-radius: 10px; overflow: hidden; background: #fff;
    box-shadow: 0 6px 20px rgba(15,23,42,.18), 0 0 0 1px rgba(15,23,42,.08);
    font: 12px/1.45 system-ui, -apple-system, "Malgun Gothic", sans-serif;
    opacity: .72; transition: opacity .15s, box-shadow .15s; }
  #reviewPanel:hover, #reviewPanel:focus-within { opacity: 1;
    box-shadow: 0 10px 28px rgba(15,23,42,.24), 0 0 0 1px rgba(15,23,42,.1); }
  #reviewPanel.collapsed { width: auto; }
  #reviewPanel.collapsed:not(.has-notes) { opacity: .35; }
  #reviewPanel.collapsed:not(.has-notes):hover,
  #reviewPanel.collapsed:not(.has-notes):focus-within { opacity: .85; }

  #reviewPanel .rp-head { display: flex; gap: 6px; align-items: center;
    background: #3f4854; color: #f3f4f6; padding: 7px 10px;
    font-weight: 600; letter-spacing: .1px; cursor: pointer; user-select: none; }
  #reviewPanel .rp-head:hover { background: #4a5462; }
  #reviewPanel .rp-head span { flex: 1; white-space: nowrap; }
  #reviewPanel .rp-head i { font-style: normal; opacity: .75; }
  #reviewPanel .rp-head .rp-count { font-variant-numeric: tabular-nums; }
  #reviewPanel .rp-head .rp-label { font-style: normal; }
  #reviewPanel.collapsed .rp-head .rp-label,
  #reviewPanel.collapsed .rp-head i { display: none; }
  #reviewPanel .rp-head button { background: none; border: none; color: inherit;
    opacity: .7; cursor: pointer; font-size: 10px; padding: 2px; line-height: 1; }
  #reviewPanel .rp-head button:hover { opacity: 1; }
  #reviewPanel .rp-head .rp-gear { display: none; font-size: 12px; }
  #reviewPanel:not(.collapsed) .rp-head .rp-gear { display: inline-block; }

  #reviewPanel .rp-body { background: #fff; overflow-y: auto; }
  #reviewPanel.collapsed .rp-body { display: none; }
  #reviewPanel .rp-empty { padding: 12px 10px; color: #8b939e; }
  #reviewPanel .rp-item { display: flex; gap: 6px; padding: 7px 10px;
    border-bottom: 1px solid #f0f1f3; cursor: pointer; }
  #reviewPanel .rp-item:last-child { border-bottom: none; }
  #reviewPanel .rp-item:hover { background: #f7f8fa; }
  #reviewPanel .rp-item > div { flex: 1; min-width: 0; }
  #reviewPanel .rp-orig { color: #8b939e; font-size: 11px; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; }
  #reviewPanel .rp-ins { color: #1f2430; }
  #reviewPanel .rp-del { background: none; border: none; color: #b9c0c9;
    cursor: pointer; align-self: flex-start; line-height: 1; padding: 3px 4px;
    border-radius: 4px; font-size: 12px; }
  #reviewPanel .rp-del:hover { background: #fdecec; color: #c0392b; }

  #reviewPanel .rp-table-opts { display: flex; flex-direction: column; gap: 4px;
    padding: 8px 10px; background: #fbfbfc; border-bottom: 1px solid #eceef1; font-size: 11.5px; color: #3f4854; }
  #reviewPanel.collapsed .rp-table-opts,
  #reviewPanel .rp-table-opts[hidden] { display: none; }
  #reviewPanel .rp-table-opts label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
  #reviewPanel .rp-table-opts input { margin: 0; }
  #reviewPanel .rp-foot { display: flex; background: #fff; border-top: 1px solid #eceef1; }
  #reviewPanel.collapsed .rp-foot { display: none; }
  #reviewPanel .rp-foot button { flex: 1; padding: 9px 6px; border: none; cursor: pointer;
    background: none; font: inherit; font-weight: 600; color: #5b6472; }
  #reviewPanel .rp-foot button:hover { background: #f1f3f6; color: #1f2430; }
  #reviewPanel .rp-foot button.rp-clear { flex: 0 0 auto; padding: 9px 12px;
    color: #97a0ac; border-right: 1px solid #eceef1; font-weight: 500; }
  #reviewPanel .rp-foot button.rp-clear:hover { background: #fdecec; color: #c0392b; }
  #reviewPanel .rp-foot button.rp-copy { color: #1f2430; }

  /* 자체 팝업(시스템 prompt/alert 대체) */
  #rpModal { position: fixed; inset: 0; z-index: 10000; display: flex;
    align-items: center; justify-content: center; background: rgba(0,0,0,.35);
    font: 14px/1.6 system-ui, -apple-system, "Malgun Gothic", sans-serif; }
  #rpModal[hidden] { display: none; }
  #rpModal .rp-dlg { background: #fff; color: #1f2430; color-scheme: light; border-radius: 10px; width: min(520px, 92vw);
    box-shadow: 0 10px 40px rgba(0,0,0,.3); overflow: hidden; }
  #rpModal.rp-positioned .rp-dlg { position: fixed; margin: 0; }
  #rpModal .rp-titlebar { padding: 8px 16px; cursor: move; user-select: none;
    background: #4b5563; border-bottom: 1px solid #4b5563;
    font-size: 12px; font-weight: 600; color: #fff; }
  #rpModal .rp-quote { padding: 12px 16px; background: #f4f5f7; border-bottom: 1px solid #dfe3e8;
    color: #444c56; max-height: 120px; overflow: auto; white-space: pre-wrap; font-size: 13px; }
  #rpModal .rp-label { padding: 12px 16px 0; font-weight: bold; }
  #rpModal .rp-input { margin: 8px 16px 0; width: calc(100% - 32px); box-sizing: border-box;
    min-height: 76px; padding: 8px 10px; background: #fff; color: #1f2430; border: 1px solid #d0d7de; border-radius: 6px;
    font: inherit; resize: vertical; }
  #rpModal .rp-btns { display: flex; gap: 8px; justify-content: flex-end; padding: 12px 16px 16px; }
  #rpModal .rp-btns button { padding: 7px 14px; border-radius: 6px; cursor: pointer;
    border: 1px solid #d0d7de; background: #fff; color: #1f2430; font: inherit; }
  #rpModal .rp-btns button.rp-ok { background: #374151; color: #fff; border-color: #374151; font-weight: bold; }
  #rpModal .rp-btns button.rp-danger { color: #b00; }
  #rpModal .rp-btns button.rp-copy-input { background: #eaf7ee; color: #1a7f37; border-color: #b7dfc2; }
  #rpModal .rp-btns button.rp-copy-input:hover { background: #dcf0e2; }
  #rpModal .rp-hint { padding: 0 16px; color: #6b7280; font-size: 12px; }

  /* 토스트(alert 대체) */
  #rpToast { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%);
    background: #222; color: #fff; padding: 10px 18px; border-radius: 8px; z-index: 10001;
    font: 13px/1.5 system-ui, -apple-system, "Malgun Gothic", sans-serif;
    opacity: 0; transition: opacity .2s; pointer-events: none; }
  #rpToast.show { opacity: .95; }

  /* 선택 직후 옆에 뜨는 작은 버튼들 */
  #rpSelBar { position: fixed; z-index: 10002; display: flex; gap: 4px; }
  #rpSelBar[hidden] { display: none; }
  #rpSelBar button { border: none; cursor: pointer; opacity: .8; transition: opacity .12s;
    background: #3f4854; color: #f3f4f6; width: 28px; height: 28px; padding: 0;
    display: flex; align-items: center; justify-content: center; border-radius: 6px;
    box-shadow: 0 4px 12px rgba(15,23,42,.28);
    font: 14px/1 system-ui, -apple-system, "Malgun Gothic", sans-serif; font-weight: 600; }
  #rpSelBar button:hover { background: #4a5462; opacity: 1; }
  #rpSelBar button.rp-hl-btn { background: #fff59d; color: #5b5220; }
  #rpSelBar button.rp-hl-btn:hover { background: #ffee80; opacity: 1; }

  /* 목차 — 접으면 왼쪽 여백에 버튼만 남는다. 펼치면 프레임(본문을 오른쪽으로 밀어냄)이나
     플로팅(본문 위에 덮는 창) 중 고른 방식으로 보인다. 폭은 --rp-toc-w 로 조절한다. */
  body { --rp-toc-width: min(var(--rp-toc-w, 240px), 80vw); }
  #rpToc { position: fixed; top: 0; left: 0; z-index: 9998; width: var(--rp-toc-width); height: 100vh;
    box-sizing: border-box; display: flex; flex-direction: column;
    background: var(--vscode-editor-background, #fff); color: var(--vscode-editor-foreground, #1f2430);
    border-right: 1px solid rgba(128,128,128,.35); user-select: none;
    font: 12.5px/1.45 system-ui, -apple-system, "Malgun Gothic", sans-serif; }
  #rpToc[hidden] { display: none; }
  #rpToc button { font: inherit; color: inherit; background: none; border: none; cursor: pointer; }
  #rpToc button:hover { background: rgba(128,128,128,.18); }
  #rpToc button:focus-visible { outline: 1px solid var(--vscode-focusBorder, #0078d4); outline-offset: -1px; }
  #rpToc .rp-toc-head { flex: none; display: flex; align-items: center; }
  #rpToc .rp-toc-levels { flex: none; display: flex; gap: 2px; padding: 0 6px 6px; }
  #rpToc .rp-toc-levels:empty { display: none; }
  #rpToc .rp-toc-mode { flex: none; width: 24px; height: 24px; margin-right: 6px; padding: 4px; border-radius: 4px; opacity: .7; }
  #rpToc .rp-toc-mode:hover { opacity: 1; }
  #rpToc .rp-toc-mode svg { display: block; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.3; }
  #rpToc .rp-toc-resize { position: absolute; z-index: 2; top: 0; bottom: 0; right: -5px; width: 8px;
    cursor: col-resize; touch-action: none; }
  #rpToc .rp-toc-resize::after { content: ''; position: absolute; top: 0; bottom: 0; left: 3px; width: 2px; }
  #rpToc .rp-toc-resize:hover::after, #rpToc .rp-toc-resize:focus-visible::after,
  #rpToc .rp-toc-resize.dragging::after { background: var(--vscode-focusBorder, #0078d4); }
  #rpToc .rp-toc-resize:focus { outline: none; }
  #rpToc.floating:not(.collapsed) { top: 8px; left: 8px; height: auto; max-height: calc(100vh - 16px);
    border: 1px solid rgba(128,128,128,.35); border-radius: 8px; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
  #rpToc .rp-toc-levels button { padding: 2px 6px; border-radius: 4px; font-size: 11px; opacity: .7; white-space: nowrap; }
  #rpToc .rp-toc-levels button[aria-pressed="true"] { opacity: 1; font-weight: 600; background: rgba(128,128,128,.25); }
  #rpToc .rp-toc-toggle { flex: 1; white-space: nowrap; padding: 8px 10px; text-align: left; font-weight: 600; }
  #rpToc .rp-toc-list { flex: 1; overflow-y: auto; padding: 2px 0 12px; }
  #rpToc .rp-toc-item { display: block; width: 100%; box-sizing: border-box; padding: 4px 10px;
    text-align: left; border-left: 2px solid transparent; overflow-wrap: anywhere;
    font-size: 13px; font-weight: 400; opacity: .72; }
  /* 단계별 위계. 굵기는 단계 표시에만 쓰고, 현재 위치는 배경과 왼쪽 선으로 구분한다. */
  #rpToc .rp-toc-item[data-depth="0"] { font-size: 14px; font-weight: 700; opacity: 1; padding-top: 7px; }
  #rpToc .rp-toc-item[data-depth="1"] { font-size: 13.5px; font-weight: 600; opacity: .9; }
  #rpToc .rp-toc-row { position: relative; }
  #rpToc .rp-toc-row[hidden] { display: none; }
  #rpToc .rp-toc-arrow { position: absolute; z-index: 1; top: 4px; width: 16px; height: 18px; padding: 0;
    border-radius: 3px; opacity: .8; }
  #rpToc .rp-toc-arrow svg { display: block; width: 12px; height: 12px; margin: 0 auto; fill: currentColor; }
  #rpToc .rp-toc-row[data-depth="0"] .rp-toc-arrow { top: 8px; }
  #rpToc .rp-toc-arrow:hover { opacity: 1; }
  #rpToc .rp-toc-arrow[aria-expanded="true"] { transform: rotate(90deg); }
  #rpToc .rp-toc-item.active { opacity: 1; background: rgba(128,128,128,.14);
    border-left-color: var(--vscode-focusBorder, #0078d4); }
  #rpToc.collapsed { top: 4px; left: 1px; width: auto; height: auto; border: none; border-radius: 5px; opacity: .6; }
  #rpToc.collapsed:hover, #rpToc.collapsed:focus-within { opacity: 1; }
  #rpToc.collapsed .rp-toc-toggle { width: 22px; padding: 3px 0; text-align: center; border-radius: 5px; }
  #rpToc.collapsed .rp-toc-list, #rpToc.collapsed .rp-toc-levels, #rpToc.collapsed .rp-toc-label,
  #rpToc.collapsed .rp-toc-mode, #rpToc.collapsed .rp-toc-resize { display: none; }
  /* 창이 좁으면 본문을 밀지 않고 위에 겹쳐 띄운다. */
  @media screen and (min-width: 700px) { body.rp-toc-open { padding-left: calc(var(--rp-toc-width) + 26px) !important; } }

  @media print { #reviewPanel, #rpModal, #rpToast, #rpSelBar, #rpToc { display: none !important; } }`;

  function init() {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    setup();
  }

  function setup() {
    const notes = [];
    const highlights = [];
    let seq = 0;
    let hlSeq = 0;

    // ── 자체 팝업 ─────────────────────────────────────────────
    const modal = document.createElement('div');
    modal.id = 'rpModal';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="rp-dlg" role="dialog" aria-modal="true">' +
      '<div class="rp-titlebar" title="' + t('드래그해서 이동', 'Drag to move') + '"><span class="rp-title-text"></span></div>' +
      '<div class="rp-quote"></div>' +
      '<div class="rp-label"></div>' +
      '<textarea class="rp-input"></textarea>' +
      '<div class="rp-hint">Ctrl+Enter ' + t('확인', 'OK') + ' · <span class="rp-hint-copy">Shift+Alt+C ' + t('복사', 'Copy') + ' · </span>Esc ' + t('취소', 'Cancel') + '</div>' +
      '<div class="rp-btns">' +
      '<button class="rp-remove rp-danger">' + t('삭제', 'Delete') + '</button>' +
      '<button class="rp-copy-input">📋 ' + t('복사', 'Copy') + '</button>' +
      '<button class="rp-cancel">' + t('취소', 'Cancel') + '</button>' +
      '<button class="rp-ok">' + t('확인', 'OK') + '</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(modal);

    const mTitle = modal.querySelector('.rp-title-text');
    const mQuote = modal.querySelector('.rp-quote');
    const mLabel = modal.querySelector('.rp-label');
    const mInput = modal.querySelector('.rp-input');
    const mHint = modal.querySelector('.rp-hint');
    const mRemove = modal.querySelector('.rp-remove');
    const mCopy = modal.querySelector('.rp-copy-input');
    const mHintCopy = modal.querySelector('.rp-hint-copy');
    const mCancel = modal.querySelector('.rp-cancel');
    const mOk = modal.querySelector('.rp-ok');
    const mDlg = modal.querySelector('.rp-dlg');
    let resolveModal = null;
    let modalLine = null;

    function closeModal(value) {
      modal.hidden = true;
      modal.classList.remove('rp-positioned');
      mDlg.style.left = mDlg.style.top = '';
      const r = resolveModal;
      resolveModal = null;
      if (r) r(value);
    }

    // 팝업을 인용문/라벨 영역을 잡고 끌어서 옮길 수 있게 한다.
    let dragging = false, dragDx = 0, dragDy = 0;
    function startDrag(e) {
      if (e.button !== undefined && e.button !== 0) return;
      dragging = true;
      const rect = mDlg.getBoundingClientRect();
      if (!modal.classList.contains('rp-positioned')) {
        modal.classList.add('rp-positioned');
        mDlg.style.left = rect.left + 'px';
        mDlg.style.top = rect.top + 'px';
      }
      dragDx = e.clientX - rect.left;
      dragDy = e.clientY - rect.top;
      e.preventDefault();
    }
    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const w = mDlg.offsetWidth, h = mDlg.offsetHeight;
      let left = e.clientX - dragDx;
      let top = e.clientY - dragDy;
      left = Math.min(Math.max(0, left), window.innerWidth - w);
      top = Math.min(Math.max(0, top), window.innerHeight - h);
      mDlg.style.left = left + 'px';
      mDlg.style.top = top + 'px';
    });
    document.addEventListener('mouseup', () => { dragging = false; });
    mDlg.querySelector('.rp-titlebar').addEventListener('mousedown', startDrag);

    // opts: { quote, label, value, showInput, showRemove, okText }
    function openModal(opts) {
      if (resolveModal) closeModal(null);   // 열려 있던 팝업은 취소 처리
      mTitle.textContent = opts.title || '';
      mQuote.textContent = opts.quote || '';
      mQuote.style.display = opts.quote ? '' : 'none';
      mLabel.textContent = opts.label || '';
      const withInput = opts.showInput !== false;
      mInput.style.display = mHint.style.display = withInput ? '' : 'none';
      mInput.value = opts.value || '';
      mRemove.style.display = opts.showRemove ? '' : 'none';
      modalLine = opts.line || null;
      // 코멘트 작성/수정 팝업(인용문 + 입력창)에서만 복사 버튼을 보인다.
      const showCopy = withInput && opts.quote;
      mCopy.style.display = showCopy ? '' : 'none';
      mHintCopy.style.display = showCopy ? '' : 'none';
      mOk.textContent = opts.okText || t('확인', 'OK');
      modal.hidden = false;
      if (withInput) { mInput.focus(); mInput.select(); } else { mOk.focus(); }
      return new Promise(res => { resolveModal = res; });
    }

    mOk.onclick = () => closeModal(mInput.style.display === 'none' ? true : mInput.value.trim());
    mCancel.onclick = () => closeModal(null);
    mRemove.onclick = () => closeModal('__remove__');
    // LLM에 바로 붙여넣을 수 있도록 '코멘트 복사'와 같은 템플릿으로 복사한다(팝업은 닫지 않는다).
    mCopy.onclick = () => {
      const instruction = mInput.value.trim();
      if (!instruction) { showToast(t('코멘트를 먼저 입력하세요.', 'Write a comment first.')); return; }
      const src = sourceUri();
      const header = src ? t('파일: ', 'File: ') + displayPath(src) + '\n\n' : '';
      const body = t('[검토대상]', '[Review item]') + '\n' +
        (modalLine ? t('- 위치: L', '- Location: L') + modalLine + '\n' : '') +
        t('- 본문: "', '- Text: "') + mQuote.textContent + t('"\n- 코멘트: ', '"\n- Comment: ') + instruction + '\n\n';
      copyText(header + body, t('복사했습니다.', 'Copied.'));
    };
    modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(null); });
    // 포커스가 입력창 밖(패널, 본문 등)에 있어도 팝업이 열려 있으면 단축키가 먹도록 document 에 건다.
    document.addEventListener('keydown', (e) => {
      if (modal.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); closeModal(null); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); mOk.click(); }
      // Shift+Alt+C: 코멘트 팝업에서 바로 복사(복사 버튼이 보일 때만).
      if (e.altKey && e.shiftKey && (e.key === 'C' || e.key === 'c')) {
        if (mCopy.style.display !== 'none') { e.preventDefault(); mCopy.click(); }
      }
    });

    const toast = document.createElement('div');
    toast.id = 'rpToast';
    document.body.appendChild(toast);
    let toastTimer = null;
    function showToast(msg) {
      toast.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
    }


    // ── 패널 UI ───────────────────────────────────────────────
    const panel = document.createElement('div');
    panel.id = 'reviewPanel';
    panel.innerHTML =
      '<div class="rp-head"><span>📝 <em class="rp-label">' + t('코멘트 ', 'Comments ') + '</em><b class="rp-count">0</b><i>' + t('건', '') + '</i></span>' +
      '<button class="rp-gear" title="' + t('표 정렬 설정', 'Table alignment') + '">⚙</button>' +
      '<button class="rp-toggle">▲</button></div>' +
      '<div class="rp-table-opts" hidden>' +
      '<label><input type="checkbox" class="rp-opt-table-center"> ' + t('표 가운데 배치', 'Center tables') + '</label>' +
      '<label><input type="checkbox" class="rp-opt-cell-center"> ' + t('표 내용 가운데 정렬', 'Center text in cells') + '</label>' +
      '</div>' +
      '<div class="rp-body"></div>' +
      '<div class="rp-foot"><button class="rp-clear">' + t('비우기', 'Clear') + '</button>' +
      '<button class="rp-copy">' + t('코멘트 복사', 'Copy comments') + '</button></div>';
    document.body.appendChild(panel);

    const listEl = panel.querySelector('.rp-body');
    const countEl = panel.querySelector('.rp-count');
    const toggleBtn = panel.querySelector('.rp-toggle');
    const gearBtn = panel.querySelector('.rp-gear');
    const tableOptsEl = panel.querySelector('.rp-table-opts');

    // ── 표 정렬 옵션(문서별 저장, 톱니바퀴로 펼침) ─────────────────
    const tableStyleEl = document.createElement('style');
    document.head.appendChild(tableStyleEl);
    const optTableCenter = panel.querySelector('.rp-opt-table-center');
    const optCellCenter = panel.querySelector('.rp-opt-cell-center');
    gearBtn.onclick = (e) => {
      e.stopPropagation();
      tableOptsEl.hidden = !tableOptsEl.hidden;
    };

    function tableOptsKey() { return 'reviewTableOpts:v1:' + docKey(); }
    function loadTableOpts() {
      try {
        const raw = localStorage.getItem(tableOptsKey());
        return raw ? JSON.parse(raw) : { tableCenter: true, cellCenter: true };
      } catch (err) { return { tableCenter: true, cellCenter: true }; }
    }
    function saveTableOpts(opts) {
      try { localStorage.setItem(tableOptsKey(), JSON.stringify(opts)); } catch (err) { /* 저장 실패 무시 */ }
    }
    function applyTableOpts() {
      const rules = [];
      if (optTableCenter.checked) rules.push('table { margin-left: auto; margin-right: auto; }');
      if (optCellCenter.checked) rules.push('table th, table td { text-align: center; }');
      tableStyleEl.textContent = rules.join('\n');
      saveTableOpts({ tableCenter: optTableCenter.checked, cellCenter: optCellCenter.checked });
    }
    const tableOpts = loadTableOpts();
    optTableCenter.checked = tableOpts.tableCenter;
    optCellCenter.checked = tableOpts.cellCenter;
    applyTableOpts();
    optTableCenter.addEventListener('change', applyTableOpts);
    optCellCenter.addEventListener('change', applyTableOpts);

    // 기본은 접힌 상태. 머리말 어디를 눌러도 펼쳐진다.
    panel.classList.add('collapsed');

    function setCollapsed(on) {
      panel.classList.toggle('collapsed', on);
      toggleBtn.textContent = on ? '▲' : '▼';
      if (on) tableOptsEl.hidden = true;
    }
    panel.querySelector('.rp-head').onclick = () => {
      setCollapsed(!panel.classList.contains('collapsed'));
    };

    function render() {
      countEl.textContent = notes.length;
      panel.classList.toggle('has-notes', notes.length > 0);
      listEl.innerHTML = '';
      if (!notes.length) {
        listEl.innerHTML = '<div class="rp-empty">' + t('본문에서 텍스트를 드래그한 뒤 옆에 뜨는 버튼을 누르세요.', 'Select text in the document, then press the button that appears next to it.') + '</div>';
        return;
      }
      notes.forEach((n, i) => {
        const row = document.createElement('div');
        row.className = 'rp-item';
        const info = document.createElement('div');
        const orig = document.createElement('div');
        orig.className = 'rp-orig';
        // 본문에서 위치를 못 찾은 코멘트는 표시해 둔다.
        const ln = (n.mark && lineOf(n.mark)) || n.line;
        orig.textContent = (i + 1) + '. ' + (n.mark ? '' : '⚠ ') +
          (ln ? 'L' + ln + ' ' : '') + '"' + n.display + '"';
        if (!n.mark) orig.title = t('본문이 바뀌어 이 문구를 찾지 못했습니다.', 'The document changed and this text could not be found.');
        const ins = document.createElement('div');
        ins.className = 'rp-ins';
        ins.textContent = n.instruction;
        info.append(orig, ins);
        const del = document.createElement('button');
        del.className = 'rp-del';
        del.textContent = '✕';
        del.title = t('이 코멘트 삭제', 'Delete this comment');
        del.onclick = (e) => { e.stopPropagation(); removeNote(n.id); };
        row.append(info, del);
        row.onclick = () => {
          if (!n.mark) { showToast(t('본문에서 이 코멘트의 위치를 찾지 못했습니다.', 'Could not find this comment in the document.')); return; }
          n.mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
          n.marks.forEach(m => m.classList.remove('rp-flash'));
          void n.mark.offsetWidth; // 재실행을 위해 리플로우 강제
          n.marks.forEach(m => m.classList.add('rp-flash'));
        };
        listEl.appendChild(row);
      });
    }

    // ── 저장/복원 (localStorage) ───────────────────────────────
    // 파일마다 따로 저장한다. 프리뷰는 file:// 이 아니라 webview 라서
    // location.pathname 은 어느 문서를 열든 늘 같다(/index.html). 그걸 열쇠로
    // 쓰면 모든 마크다운이 같은 칸을 공유해 남의 코멘트가 딸려 나온다.
    // 프리뷰가 심어 두는 설정에서 실제 문서 URI(source)를 꺼내 쓴다.
    function sourceUri() {
      try {
        const el = document.getElementById('vscode-markdown-preview-data');
        const raw = el && el.getAttribute('data-settings');
        return (raw && JSON.parse(raw).source) || null;
      } catch (err) {
        return null;   // 설정이 없거나 형식이 다른 환경
      }
    }

    function docKey() {
      return sourceUri() || location.pathname;   // 프리뷰 밖에서의 대비책
    }

    // file:///d%3A/a/b.md 같은 URI 를 d:/a/b.md 로 편다.
    // 에이전트가 그대로 열 수 있는 형태가 낫다.
    function displayPath(uri) {
      if (!uri) return null;
      let p = String(uri).replace(/^file:\/\/\//, '');
      try { p = decodeURIComponent(p); } catch (err) { /* 잘못된 이스케이프 */ }
      return p;
    }

    // 스크립트가 meta 태그보다 먼저 실행될 수도 있으니 값을 미리 굳히지 않고,
    // 처음 쓸 때 한 번 구해서 기억한다.
    let storeKey = null;
    function key() {
      if (storeKey === null) storeKey = 'reviewNotes:v3:' + docKey();
      return storeKey;
    }

    let hlStoreKey = null;
    function hlKey() {
      if (hlStoreKey === null) hlStoreKey = 'reviewHighlights:v1:' + docKey();
      return hlStoreKey;
    }

    function save() {
      try {
        if (!notes.length) { localStorage.removeItem(key()); }
        else {
          localStorage.setItem(key(), JSON.stringify(
            notes.map(n => ({
              id: n.id, original: n.original, display: n.display,
              instruction: n.instruction, occ: n.occ, line: n.line
            }))
          ));
        }
      } catch (err) {
        /* 사생활 보호 모드 등 저장이 막힌 환경 */
      }
      saveHighlights();
    }

    function saveHighlights() {
      try {
        if (!highlights.length) { localStorage.removeItem(hlKey()); return; }
        localStorage.setItem(hlKey(), JSON.stringify(
          highlights.map(h => ({ id: h.id, original: h.original, occ: h.occ, memo: h.memo || '' }))
        ));
      } catch (err) {
        /* 사생활 보호 모드 등 저장이 막힌 환경 */
      }
    }

    const TOOL_UI = '#reviewPanel, #rpModal, #rpToast, #rpToc, #rpSelBar, script, style, noscript';

    // 본문 텍스트 노드만 모은다(도구 UI·스크립트는 제외).
    function contentTextNodes() {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (!n.nodeValue) return NodeFilter.FILTER_REJECT;
          const el = n.parentElement;
          if (!el || el.closest(TOOL_UI)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      const out = [];
      let n;
      while ((n = walker.nextNode())) out.push(n);
      return out;
    }

    // 같은 문구가 여러 번 나올 수 있으므로 '몇 번째 등장인지'를 위치 기억용 열쇠로 쓴다.
    function countUpTo(haystack, needle) {
      let c = 0, i = haystack.indexOf(needle);
      while (i !== -1) { c++; i = haystack.indexOf(needle, i + 1); }
      return c;
    }

    // 저장할 때와 복원할 때 같은 본문 문자열을 봐야 한다. 예전엔 document.body
    // 전체를 Range 로 직렬화했는데, 거기엔 코멘트 목록 패널 텍스트까지 섞여
    // 들어가 등장 횟수가 부풀려졌다(복원 시 그 번째 등장이 없어 실패).
    function occurrenceOf(range, text) {
      const nodes = contentTextNodes();
      const pre = document.createRange();
      pre.setStart(document.body, 0);
      pre.setEnd(range.startContainer, range.startOffset);

      // 문서 순서대로 훑다가 선택 시작점에 닿으면 멈춘다.
      let before = '';
      for (const n of nodes) {
        if (n === range.startContainer) {
          before += n.nodeValue.slice(0, range.startOffset);
          break;
        }
        if (pre.comparePoint(n, 0) > 0) break;   // 시작점보다 뒤 → 그만
        before += n.nodeValue;
      }
      return countUpTo(before + text, text);
    }

    // occ 번째 등장 위치를 다시 찾아 Range 로 돌려준다(못 찾으면 null).
    function rangeForOccurrence(text, occ) {
      const nodes = contentTextNodes();
      let full = '';
      const starts = [];
      for (const n of nodes) { starts.push(full.length); full += n.nodeValue; }

      let at = -1;
      for (let k = 0, i = full.indexOf(text); k < occ && i !== -1; k++) {
        at = i;
        i = full.indexOf(text, i + 1);
      }
      if (at < 0) return null;

      // offset 이 두 텍스트 노드의 경계에 정확히 걸치면 시작점과 끝점을 다르게
      // 판정해야 한다. 끝점은(예: 요소의 마지막 글자까지 선택한 경우) '뒤 노드의
      // 시작'이 아니라 '앞 노드의 끝'으로 판정해야 range 끝점이 다음 형제 요소
      // 쪽으로 새어나가 extractContents() 가 원래 요소(h3 등)를 통째로 복제해
      // 버리는 일을 막는다. 반대로 시작점을 '앞 노드의 끝'으로 판정하면, 그
      // 앞 노드가 문단 사이 공백(개행) 텍스트 노드일 때 range 시작점이 그
      // 문단 밖으로 새어나가 <p> 가 둘로 쪼개진다. 그래서 시작점은 '뒤 노드의
      // 시작'을, 끝점은 '앞 노드의 끝'을 우선한다.
      const locate = (offset, preferNext) => {
        for (let j = 0; j < nodes.length; j++) {
          const len = nodes[j].nodeValue.length;
          const end = starts[j] + len;
          if (preferNext && offset === end && j + 1 < nodes.length) continue;
          if (offset <= end) return { node: nodes[j], offset: offset - starts[j] };
        }
        return null;
      };
      const a = locate(at, true), b = locate(at + text.length, false);
      if (!a || !b) return null;
      const r = document.createRange();
      try {
        r.setStart(a.node, a.offset);
        r.setEnd(b.node, b.offset);
      } catch (err) {
        return null;
      }
      return r;
    }

    // 앞뒤 공백을 범위 밖으로 밀어낸다(경계가 텍스트 노드일 때만).
    function trimRange(r) {
      for (let i = 0; i < 500; i++) {
        const c = r.startContainer;
        if (c.nodeType === 3 && r.startOffset < c.nodeValue.length &&
          /\s/.test(c.nodeValue[r.startOffset])) { r.setStart(c, r.startOffset + 1); }
        else break;
      }
      for (let i = 0; i < 500; i++) {
        const c = r.endContainer;
        if (c.nodeType === 3 && r.endOffset > 0 &&
          /\s/.test(c.nodeValue[r.endOffset - 1])) { r.setEnd(c, r.endOffset - 1); }
        else break;
      }
      return r;
    }

    // 목록·팝업·복사문에 쓸 한 줄짜리 문구.
    function collapse(text) { return text.replace(/\s+/g, ' ').trim(); }

    // 쪼개면 깨지는 요소. 일부만 선택돼도 통째로 감싼다.
    const ATOMIC = '.katex, svg, math';

    // 범위 안의 글자를 <mark> 로 감싸고, 만든 mark 를 문서 순서대로 돌려준다.
    // 범위를 통째로 <mark> 하나에 옮기면 <td>·<li>·<p> 가 제자리에서 빠져나와
    // 표나 문단이 깨진다. 그래서 블록 구조는 건드리지 않고, 블록마다 그 안에서
    // 이어지는 인라인 노드끼리만 감싼다. 본문 텍스트도 그대로라 복원에 지장이 없다.
    function paint(range, setup) {
      // 경계에 걸친 텍스트 노드를 잘라, 각 노드가 범위 안 아니면 밖이 되게 한다.
      const e = range.endContainer;
      if (e.nodeType === 3 && range.endOffset < e.nodeValue.length) e.splitText(range.endOffset);
      const s = range.startContainer;
      if (s.nodeType === 3 && range.startOffset > 0) {
        const collapsed = range.collapsed;
        const rest = s.splitText(range.startOffset);
        if (!collapsed) range.setStart(rest, 0);
      }

      const inRange = (n) => {
        const len = n.nodeType === 3 ? n.nodeValue.length : n.childNodes.length;
        return range.comparePoint(n, 0) === 0 && range.comparePoint(n, len) === 0;
      };
      // 요소의 글자가 모두 범위 안에 있는지. 글자가 없는 요소(img, br)는 요소 자체로 본다.
      const covered = (n) => {
        if (n.nodeType === 3) return inRange(n);
        const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
        let any = false, x;
        while ((x = w.nextNode())) {
          if (!x.nodeValue) continue;
          if (!inRange(x)) return false;
          any = true;
        }
        return any || inRange(n);
      };
      const inline = (n) => {
        if (n.nodeType === 3) return true;
        if (n.nodeType !== 1) return false;
        if (n.matches(ATOMIC)) return true;
        const d = getComputedStyle(n).display;
        if (d !== 'inline') return d.startsWith('inline');
        return Array.from(n.childNodes).every(c => c.nodeType === 8 || inline(c));
      };
      const blank = n => n.nodeType === 3 && !n.nodeValue.trim();

      const runs = [];
      const visit = (parent) => {
        let run = [];
        const flush = () => {
          if (!run.length) return;
          // 셀·행·문단 사이의 공백뿐인 노드는 감싸지 않는다(<tr> 안의 <mark> 는 표를 깨뜨린다).
          const before = run[0].previousSibling, after = run[run.length - 1].nextSibling;
          if (!run.every(blank) || (before && after && inline(before) && inline(after))) runs.push(run);
          run = [];
        };
        Array.from(parent.childNodes).forEach(n => {
          if (n.nodeType === 3) {
            if (n.nodeValue && inRange(n)) run.push(n); else flush();
            return;
          }
          if (n.nodeType !== 1 || !range.intersectsNode(n) || n.matches(TOOL_UI) ||
            getComputedStyle(n).display === 'none') { flush(); return; }
          if (n.matches(ATOMIC) || (inline(n) && covered(n))) { run.push(n); return; }
          flush();
          visit(n);
        });
        flush();
      };
      let root = range.commonAncestorContainer;
      if (root.nodeType !== 1) root = root.parentElement;
      for (let a; (a = root.closest(ATOMIC)); ) root = a.parentElement;
      visit(root);
      if (!runs.length) throw new Error('nothing to mark');

      return runs.map(run => {
        const mark = document.createElement('mark');
        setup(mark);
        run[0].parentNode.insertBefore(mark, run[0]);
        mark.append(...run);
        return mark;
      });
    }

    // paint 를 되돌린다.
    function unpaint(marks) {
      (marks || []).forEach(mark => {
        const parent = mark.parentNode;
        if (!parent) return;
        while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
        parent.removeChild(mark);
        parent.normalize();
      });
    }

    const noteTitle = instruction => instruction + t(' (클릭: 수정/삭제)', ' (click to edit or delete)');

    function wrap(range, id, instruction) {
      return paint(range, mark => {
        mark.dataset.noteId = id;
        mark.title = noteTitle(instruction);
      });
    }

    // 형광펜의 메모 표시를 갱신한다. 점은 마지막 조각에만 찍는다.
    function applyHighlightMemo(marks, memo) {
      marks.forEach((mark, i) => {
        mark.title = memo ? t('메모: ', 'Memo: ') + memo + t(' (클릭: 메모 수정)', ' (click to edit)') : t('클릭: 메모 추가', 'Click to add a memo');
        if (memo && i === marks.length - 1) mark.dataset.hlMemo = '1'; else delete mark.dataset.hlMemo;
      });
    }

    function wrapHighlight(range, id, memo) {
      const marks = paint(range, mark => { mark.dataset.hlId = id; });
      applyHighlightMemo(marks, memo);
      return marks;
    }

    // 마크다운 프리뷰는 본문을 비동기로 채워 넣을 때가 있어, DOMContentLoaded
    // 시점엔 아직 텍스트가 비어 있거나 일부만 있을 수 있다. 그 상태에서 바로
    // 복원을 시도하면 원문을 못 찾으므로, 본문이 채워질 때까지 잠시 재시도한다.
    function restore(attempt) {
      attempt = attempt || 0;
      let saved = [];
      try {
        saved = JSON.parse(localStorage.getItem(key()) || '[]');
      } catch (err) {
        return;
      }
      if (!Array.isArray(saved) || !saved.length) return;

      // "글자가 하나라도 있으면 준비됨"으로 보면, 프리뷰가 본문을 조금씩 채우는
      // 도중에 통과해 버려 아직 없는 문단의 코멘트를 잃는다. 저장된 원문이 모두
      // 본문에 보일 때까지 기다리고, 그래도 안 되면 마지막에 있는 대로 복원한다.
      const allFound = saved.every(rec =>
        rec && rec.original && rangeForOccurrence(rec.original, rec.occ || 1));
      if (!allFound && attempt < 20) {
        setTimeout(() => restore(attempt + 1), 150);
        return;
      }

      let lost = 0;
      saved.forEach(rec => {
        if (!rec || !rec.original || !rec.instruction) return;
        seq = Math.max(seq, parseInt(rec.id, 10) || 0);
        const note = {
          id: String(rec.id), original: rec.original,
          display: rec.display || collapse(rec.original),
          instruction: rec.instruction, occ: rec.occ || 1,
          line: rec.line || null, mark: null, marks: []   // mark 는 첫 조각
        };
        const r = rangeForOccurrence(rec.original, note.occ);
        if (r) {
          try {
            note.marks = wrap(r, note.id, rec.instruction);
            note.mark = note.marks[0];
            // 본문이 편집됐을 수 있으니 지금 위치에서 줄 번호를 다시 읽는다.
            note.line = lineOf(note.mark) || note.line;
          } catch (err) {
            lost++;   // 다시 감쌀 수 없는 범위
          }
        } else {
          lost++;     // 본문이 바뀌어 원문을 못 찾는 경우
        }
        notes.push(note);
      });
      render();
      if (lost) showToast(t('코멘트 ' + lost + '건은 본문에서 위치를 찾지 못했습니다(내용은 남아 있음).',
        'Comments not found in the document: ' + lost + '. They are still in the list.'));
    }

    function restoreHighlights(attempt) {
      attempt = attempt || 0;
      let saved = [];
      try {
        saved = JSON.parse(localStorage.getItem(hlKey()) || '[]');
      } catch (err) {
        return;
      }
      if (!Array.isArray(saved) || !saved.length) return;

      const allFound = saved.every(rec =>
        rec && rec.original && rangeForOccurrence(rec.original, rec.occ || 1));
      if (!allFound && attempt < 20) {
        setTimeout(() => restoreHighlights(attempt + 1), 150);
        return;
      }

      saved.forEach(rec => {
        if (!rec || !rec.original) return;
        hlSeq = Math.max(hlSeq, parseInt(rec.id, 10) || 0);
        const r = rangeForOccurrence(rec.original, rec.occ || 1);
        if (!r) return;
        try {
          const memo = rec.memo || '';
          const marks = wrapHighlight(r, String(rec.id), memo);
          highlights.push({ id: String(rec.id), original: rec.original, occ: rec.occ || 1, memo, mark: marks[0], marks });
        } catch (err) {
          /* 다시 감쌀 수 없는 범위는 건너뛴다 */
        }
      });
    }

    // ── 삭제: 코멘트 + 본문 하이라이트 원복 ──────────────────
    function removeNote(id) {
      const i = notes.findIndex(n => n.id === id);
      if (i < 0) return;
      unpaint(notes[i].marks);
      notes.splice(i, 1);
      render();
      save();
    }

    panel.querySelector('.rp-clear').onclick = async () => {
      if (!notes.length) return showToast(t('남긴 코멘트가 없습니다.', 'There are no comments yet.'));
      const ok = await openModal({
        title: t('확인', 'Confirm'),
        label: t('남긴 코멘트 ' + notes.length + '건을 모두 삭제할까요?', 'Delete all comments (' + notes.length + ')?'),
        showInput: false, okText: t('모두 삭제', 'Delete all'),
      });
      if (!ok) return;
      notes.slice().forEach(n => removeNote(n.id));
      showToast(t('모두 삭제했습니다.', 'All comments deleted.'));
    };

    // ── 텍스트 선택 → 코멘트 입력 ────────────────────────────
    function clearSelection() {
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
    }

    // 프리뷰는 스크롤 동기화를 위해 블록 요소마다 data-line 을 달아 둔다(0-based).
    // 마크다운 문단은 줄바꿈 없이 한 줄이므로, 블록의 시작 줄이 곧 그 문구가
    // 있는 줄이다. 원본 .md 의 줄 번호로 되돌려 준다. 못 찾으면 null.
    function lineOf(node) {
      let el = node && (node.nodeType === 1 ? node : node.parentElement);
      for (; el && el !== document.body; el = el.parentElement) {
        const v = el.getAttribute && el.getAttribute('data-line');
        if (v !== null && v !== undefined && v !== '') {
          const n = parseInt(v, 10);
          if (!isNaN(n)) return n + 1;   // 0-based -> 사람이 세는 1-based
        }
      }
      return null;
    }

    async function addNote(range) {
      clearSelection();

      // Selection.toString() 은 공백을 축약하지만 Range.toString() 은 원본 그대로다.
      // 복원할 때 DOM 텍스트와 대조해야 하므로 원본 쪽을 저장한다.
      const raw = range.toString();
      const text = collapse(raw);
      if (!text) return;

      // mark 를 넣기 전이라 range 시작 위치로 줄번호를 미리 구해 둔다(팝업 복사 버튼용).
      const line = lineOf(range.startContainer);
      const note = await openModal({ title: t('코멘트 입력', 'Add comment'), quote: text, label: t('이 부분에 대한 코멘트:', 'Comment on this text:'), line });
      if (!note) return;

      // mark 를 넣기 전에 '몇 번째 등장'인지 세어 둔다(넣고 나면 순번이 흔들린다).
      const occ = occurrenceOf(range, raw);
      let marks;
      try {
        marks = wrap(range, String(++seq), note);
      } catch (err) {
        showToast(t('이 범위에는 표시를 넣을 수 없습니다. 한 문단 안에서 선택해 주세요.', 'Cannot add a comment to this selection. Select text within one paragraph.'));
        return;
      }
      notes.push({
        id: marks[0].dataset.noteId, original: raw, display: text,
        instruction: note, occ, line: lineOf(marks[0]), mark: marks[0], marks
      });
      render();
      save();
    }

    function addHighlight(range) {
      clearSelection();
      const raw = range.toString();
      if (!collapse(raw)) return;

      const occ = occurrenceOf(range, raw);
      let marks;
      try {
        marks = wrapHighlight(range, String(++hlSeq), '');
      } catch (err) {
        showToast(t('이 범위에는 형광펜을 칠할 수 없습니다. 한 문단 안에서 선택해 주세요.', 'Cannot highlight this selection. Select text within one paragraph.'));
        return;
      }
      highlights.push({ id: marks[0].dataset.hlId, original: raw, occ, memo: '', mark: marks[0], marks });
      saveHighlights();
    }

    function removeHighlight(id) {
      const i = highlights.findIndex(h => h.id === id);
      if (i < 0) return;
      unpaint(highlights[i].marks);
      highlights.splice(i, 1);
      saveHighlights();
    }

    // 형광펜 자체의 메모(수정용 코멘트와는 별개, 삭제도 이 팝업에서 처리한다).
    async function editHighlightMemo(mark) {
      const h = highlights.find(x => x.id === mark.dataset.hlId);
      if (!h) return;
      clearSelection();
      const next = await openModal({
        title: t('형광펜 메모', 'Highlight memo'), quote: collapse(h.original), label: t('형광펜 메모:', 'Memo for this highlight:'), value: h.memo || '', showRemove: true,
        line: lineOf(mark),
      });
      if (next === null) return;
      if (next === '__remove__') { removeHighlight(h.id); return; }
      h.memo = next;
      applyHighlightMemo(h.marks, h.memo);
      saveHighlights();
    }

    async function editNote(mark) {
      const n = notes.find(x => x.id === mark.dataset.noteId);
      if (!n) return;
      clearSelection();
      const next = await openModal({
        title: t('코멘트 수정', 'Edit comment'), quote: n.display, label: t('코멘트:', 'Comment:'), value: n.instruction, showRemove: true,
        line: (n.mark && lineOf(n.mark)) || n.line,
      });
      if (next === null) return;
      if (next === '__remove__' || next === '') { removeNote(n.id); return; }
      n.instruction = next;
      n.marks.forEach(m => { m.title = noteTitle(n.instruction); });
      render();
      save();
    }

    // ── 선택 직후 뜨는 작은 버튼들(코멘트 · 형광펜) ───────────────
    // 드래그하자마자 입력창을 띄우면 성가시므로, 버튼을 한 번 눌러야 열리게 한다.
    const selBar = document.createElement('div');
    selBar.id = 'rpSelBar';
    selBar.hidden = true;
    selBar.innerHTML =
      '<button type="button" class="rp-note-btn" title="' + t('선택한 부분에 코멘트 추가', 'Comment on the selection') + '">\uD83D\uDCAC</button>' +
      '<button type="button" class="rp-hl-btn" title="' + t('선택한 부분에 형광펜 표시', 'Highlight the selection') + '">\uD83D\uDD8D</button>';
    document.body.appendChild(selBar);

    const selBtn = selBar.querySelector('.rp-note-btn');
    const hlBtn = selBar.querySelector('.rp-hl-btn');

    let pendingRange = null;

    function hideSelBtn() { selBar.hidden = true; pendingRange = null; }

    // 버튼을 누르는 순간 선택이 풀리지 않도록 기본 동작을 막는다.
    selBar.addEventListener('mousedown', e => e.preventDefault());
    selBtn.onclick = () => {
      const r = pendingRange;
      hideSelBtn();
      if (r) addNote(r);
    };
    hlBtn.onclick = () => {
      const r = pendingRange;
      hideSelBtn();
      if (r) addHighlight(r);
    };

    function showSelBtn(range, atX, atY) {
      pendingRange = range;
      selBar.hidden = false;
      // 마우스를 놓은 지점(atX/atY) 바로 옆에 붙인다. 좌표가 없으면(키보드 선택 등)
      // 선택의 끝부분 오른쪽 아래로 대체한다.
      const rects = range.getClientRects();
      const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
      const w = selBar.offsetWidth, h = selBar.offsetHeight;
      let x = (atX != null ? atX : rect.right) + 10;
      let y = (atY != null ? atY : rect.bottom) + 10;
      if (x + w + 8 > window.innerWidth) x = Math.max(4, window.innerWidth - w - 8);
      if (y + h + 8 > window.innerHeight) y = Math.max(4, (atY != null ? atY : rect.top) - h - 10);
      selBar.style.left = x + 'px';
      selBar.style.top = y + 'px';
    }

    document.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;   // 우클릭은 컨텍스트 메뉴 쪽에서 처리한다
      if (selBar.contains(e.target)) return;
      if (modal.contains(e.target) || panel.contains(e.target) || toc.contains(e.target)) { hideSelBtn(); return; }
      if (e.target.closest && e.target.closest('mark[data-note-id], mark[data-hl-id]')) { hideSelBtn(); return; }
      // 클릭으로 선택이 풀리는 처리가 끝난 뒤에 판단한다.
      setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) { hideSelBtn(); return; }
        const range = trimRange(sel.getRangeAt(0).cloneRange());
        if (!collapse(range.toString())) { hideSelBtn(); return; }
        showSelBtn(range, e.clientX, e.clientY);
      }, 0);
    });

    document.addEventListener('mousedown', (e) => {
      if (!selBar.hidden && !selBar.contains(e.target)) hideSelBtn();
    }, true);
    document.addEventListener('scroll', hideSelBtn, true);
    window.addEventListener('resize', hideSelBtn);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hideSelBtn();
    });

    // ── 표시된 부분 클릭 → 코멘트/형광펜 메모 수정(삭제도 같은 팝업에서) ─────
    document.addEventListener('click', (e) => {
      const mark = e.target.closest && e.target.closest('mark[data-note-id]');
      if (mark) { editNote(mark); return; }
      const hl = e.target.closest && e.target.closest('mark[data-hl-id]');
      if (hl) { editHighlightMemo(hl); return; }
    });

    // ── 복사 ───────────────────────────────────────────────────
    function copyText(text, msg) {
      const done = () => showToast(msg);
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
      } else {
        fallbackCopy(text, done);   // file:// 로 열었을 때 대비
      }
    }

    panel.querySelector('.rp-copy').onclick = () => {
      if (!notes.length) return showToast(t('남긴 코멘트가 없습니다.', 'There are no comments yet.'));
      // 파일 경로를 머리말로 붙여 둔다. 에이전트가 어느 문서인지 바로 안다.
      // 프리뷰 밖이면 docKey() 가 /index.html 같은 값을 주므로 그때는 생략한다.
      const src = sourceUri();
      let result = src ? t('파일: ', 'File: ') + displayPath(src) + '\n\n' : '';
      notes.forEach((n, idx) => {
        // 복사 직전에 다시 읽는다(그 사이 본문이 바뀌었을 수 있다).
        const line = (n.mark && lineOf(n.mark)) || n.line;
        result += t('[검토대상 ', '[Review item ') + (idx + 1) + ']\n' +
          (line ? t('- 위치: L', '- Location: L') + line + '\n' : '') +
          t('- 본문: "', '- Text: "') + n.display + t('"\n- 코멘트: ', '"\n- Comment: ') + n.instruction + '\n\n';
      });
      copyText(result, t('코멘트 ' + notes.length + '건을 클립보드에 복사했습니다.',
        'Copied to the clipboard. Comments: ' + notes.length));
    };

    function fallbackCopy(text, done) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      if (ok) { done(); return; }
      console.log(text);
      // 자동 복사가 막힌 환경(웹뷰 CSP 등) — 팝업에 띄워 직접 긁어 복사하도록 한다.
      openModal({ title: t('자동 복사 실패', 'Could not copy automatically'), label: t('자동 복사가 막혀 있습니다. 아래 내용을 직접 선택해 복사하세요 (Ctrl+A, Ctrl+C):', 'Automatic copying is blocked. Select the text below and copy it yourself (Ctrl+A, Ctrl+C):'), value: text, showInput: true, okText: t('닫기', 'Close') });
    }

    // ── 목차 ───────────────────────────────────────────────────
    const TOC_KEY = 'reviewTocOpen:v1';   // 펼침 여부는 모든 문서가 공유한다
    const toc = document.createElement('nav');
    toc.id = 'rpToc';
    toc.hidden = true;
    toc.setAttribute('aria-label', t('목차', 'Table of contents'));
    toc.innerHTML = '<div class="rp-toc-head">' +
      '<button type="button" class="rp-toc-toggle">☰<span class="rp-toc-label">' + t(' 목차', ' Contents') + '</span></button>' +
      '<button type="button" class="rp-toc-mode"></button></div>' +
      '<div class="rp-toc-levels" role="group" aria-label="' + t('목차 펼침 단계', 'Heading levels to show') + '"></div>' +
      '<div class="rp-toc-list"></div>' +
      '<div class="rp-toc-resize" role="separator" aria-orientation="vertical" tabindex="0"></div>';
    document.body.appendChild(toc);
    const tocToggle = toc.querySelector('.rp-toc-toggle');
    const tocList = toc.querySelector('.rp-toc-list');
    let tocOpen = false;
    try { tocOpen = localStorage.getItem(TOC_KEY) === '1'; } catch (err) { /* 저장이 막힌 환경 */ }
    const tocLevels = toc.querySelector('.rp-toc-levels');
    const tocMode = toc.querySelector('.rp-toc-mode');
    const tocResize = toc.querySelector('.rp-toc-resize');
    const TOC_FLOAT_KEY = 'reviewTocFloating:v1';
    const TOC_WIDTH_KEY = 'reviewTocWidth:v1';
    const TOC_MIN = 160, TOC_DEFAULT = 240;
    let tocFloating = true;   // 기본은 플로팅. 프레임을 직접 고른 경우에만 '0' 이 저장돼 있다
    let tocWidth = TOC_DEFAULT;
    try {
      tocFloating = localStorage.getItem(TOC_FLOAT_KEY) !== '0';
      tocWidth = parseInt(localStorage.getItem(TOC_WIDTH_KEY), 10) || TOC_DEFAULT;
    } catch (err) { /* 저장이 막힌 환경 */ }
    const TOC_DEPTH_KEY = 'reviewTocDepth:v1';
    let tocDepth = 0;   // 몇 단계까지 보일지(0 = 전체)
    try { tocDepth = parseInt(localStorage.getItem(TOC_DEPTH_KEY), 10) || 0; } catch (err) { /* 저장이 막힌 환경 */ }
    let tocRows = [];             // { row, item, arrow, key, depth, parent, kids }
    const tocFolds = new Map();   // 화살표로 직접 여닫은 제목만 기억한다(단계 버튼을 누르면 초기화)
    let headings = [];
    let tocSignature = '';
    let tocActive = -1;

    // 프리뷰는 더블클릭하면 편집기로 전환하므로, 목차를 연달아 눌러도 넘어가지 않게 한다.
    toc.addEventListener('dblclick', e => e.stopPropagation());

    function headingText(h) {
      const copy = h.cloneNode(true);
      copy.querySelectorAll('.katex-mathml').forEach(n => n.remove());   // 수식이 두 번 나오는 것 방지
      return collapse(copy.textContent);
    }

    function applyTocOpen() {
      toc.classList.toggle('collapsed', !tocOpen);
      document.body.classList.toggle('rp-toc-open', tocOpen && !toc.hidden && !tocFloating);
      toc.classList.toggle('floating', tocFloating);
      // 버튼에는 누르면 바뀔 모양을 그린다.
      tocMode.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true">' + (tocFloating
        ? '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><path d="M6 2.5v11"/>'
        : '<path d="M5.5 5.5v-3h9v8h-4"/><rect x="1.5" y="5.5" width="9" height="8" rx="1"/>') + '</svg>';
      tocMode.title = tocFloating
        ? t('프레임으로 보기(본문 옆에 고정)', 'Dock beside the text')
        : t('플로팅 창으로 보기(본문 위에 덮기)', 'Float over the text');
      tocMode.setAttribute('aria-label', tocMode.title);
      tocToggle.title = tocOpen ? t('목차 접기', 'Hide table of contents') : t('목차 펼치기', 'Show table of contents');
      tocToggle.setAttribute('aria-label', tocToggle.title);
      tocToggle.setAttribute('aria-expanded', String(tocOpen));
    }

    const withinDepth = r => tocDepth === 0 || r.depth < tocDepth;
    const defaultOpen = r => r.kids.some(withinDepth);
    const isOpen = r => tocFolds.has(r.key) ? tocFolds.get(r.key) : defaultOpen(r);

    // 단계 버튼과 화살표 상태를 합쳐 각 제목을 보이거나 숨긴다. 화살표로 연 것이 단계보다 우선한다.
    function applyTocDepth() {
      tocRows.forEach(r => {   // 부모가 항상 앞에 있으므로 순서대로 정하면 된다
        const p = r.parent;
        const shown = p && tocFolds.has(p.key) ? tocFolds.get(p.key) : withinDepth(r);
        r.row.hidden = !shown || !!(p && p.row.hidden);
        if (r.arrow) {
          const open = isOpen(r);
          r.arrow.setAttribute('aria-expanded', String(open));
          r.arrow.title = open ? t('하위 제목 접기', 'Collapse subheadings') : t('하위 제목 펼치기', 'Expand subheadings');
          r.arrow.setAttribute('aria-label', r.item.textContent + ' ' + r.arrow.title);
        }
      });
      // 고른 단계의 버튼이 이 문서에 없으면 모두 보이는 상태이므로 '전체'로 표시한다.
      // 화살표로 따로 여닫은 제목이 있으면 어느 단계에도 해당하지 않아 표시를 끈다.
      const btns = Array.from(tocLevels.children);
      const current = btns.some(b => +b.dataset.level === tocDepth) ? tocDepth : 0;
      const custom = tocRows.some(r => r.arrow && tocFolds.has(r.key));
      btns.forEach(b => {
        b.setAttribute('aria-pressed', String(!custom && +b.dataset.level === current));
      });
    }

    function toggleTocRow(r) {
      const open = !isOpen(r);
      if (open === defaultOpen(r)) tocFolds.delete(r.key); else tocFolds.set(r.key, open);
      applyTocDepth();
      updateTocActive();
    }

    // 문서에 실제로 있는 단계에 맞춰 버튼을 만든다(1·2·3단계, 전체).
    function buildTocLevels(depthCount) {
      const levels = [1, 2, 3].filter(n => n < depthCount);   // 마지막 단계는 전체와 같아 뺀다
      tocLevels.replaceChildren(...(levels.length ? levels.concat(0) : []).map(n => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.level = n;
        b.textContent = n ? t(n + '단계', 'L' + n) : t('전체', 'All');
        b.title = n ? t(n + '단계 제목까지만 보기', 'Show headings down to level ' + n) : t('모든 제목 보기', 'Show all headings');
        b.onclick = () => {
          tocDepth = n;
          tocFolds.clear();
          try { localStorage.setItem(TOC_DEPTH_KEY, String(n)); } catch (err) { /* 저장 실패 무시 */ }
          applyTocDepth();
          updateTocActive();
        };
        return b;
      }));
    }

    function refreshToc() {
      const items = [];
      document.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(el => {
        const text = headingText(el);
        if (text) items.push({ el, text, level: +el.tagName[1] });
      });
      headings = items.map(x => x.el);
      // 목차를 그리는 것도 DOM 변경이라, 내용이 같으면 다시 그리지 않아야 감시가 맴돌지 않는다.
      const signature = JSON.stringify(items.map(x => [x.level, x.text]));
      if (signature !== tocSignature) {
        tocSignature = signature;
        // h1 다음에 h3 이 바로 오는 문서도 있으므로, 쓰인 단계끼리만 순서를 매긴다.
        const used = [...new Set(items.map(x => x.level))].sort();
        const seen = {}, path = [];
        tocRows = items.map((x, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'rp-toc-item';
          b.textContent = x.text;
          const depth = used.indexOf(x.level);
          b.dataset.depth = depth;
          b.style.paddingLeft = 20 + depth * 14 + 'px';
          b.onclick = () => {
            if (headings[i]) headings[i].scrollIntoView({ behavior: 'smooth', block: 'start' });
          };
          const row = document.createElement('div');
          row.className = 'rp-toc-row';
          row.dataset.depth = depth;
          row.appendChild(b);
          // 문서를 고쳐 목차를 다시 그려도 접힘이 유지되도록 제목 문구로 기억한다(같은 문구는 순번으로 구분).
          const name = x.level + ' ' + x.text;
          seen[name] = (seen[name] || 0) + 1;
          while (path.length && path[path.length - 1].depth >= depth) path.pop();
          const r = { row, item: b, arrow: null, key: name + ' ' + seen[name], depth,
            parent: path[path.length - 1] || null, kids: [] };
          if (r.parent) r.parent.kids.push(r);
          path.push(r);
          return r;
        });
        tocRows.filter(r => r.kids.length).forEach(r => {
          r.arrow = document.createElement('button');
          r.arrow.type = 'button';
          r.arrow.className = 'rp-toc-arrow';
          r.arrow.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1l7 5-7 5z"/></svg>';   // 글자(▸)는 글꼴에 따라 점처럼 작아진다
          r.arrow.style.left = 4 + r.depth * 14 + 'px';
          r.arrow.onclick = () => toggleTocRow(r);
          r.row.prepend(r.arrow);
        });
        tocList.replaceChildren(...tocRows.map(r => r.row));
        tocActive = -1;
        buildTocLevels(used.length);
        applyTocDepth();
        toc.hidden = !items.length;
        applyTocOpen();
      }
      updateTocActive();
    }

    // 지금 읽는 위치의 제목을 강조한다.
    function updateTocActive() {
      if (!tocOpen || toc.hidden) return;
      let at = -1;
      headings.forEach((h, i) => { if (h.getBoundingClientRect().top <= 60) at = i; });
      const rows = tocRows.map(r => r.item);
      while (at >= 0 && tocRows[at] && tocRows[at].row.hidden) at--;   // 숨은 제목이면 그 상위 제목을 강조한다
      if (at === tocActive) return;
      if (rows[tocActive]) rows[tocActive].classList.remove('active');
      tocActive = at;
      const row = rows[at];
      if (!row) return;
      row.classList.add('active');
      // scrollIntoView 는 진행 중인 본문 스크롤을 끊을 수 있어 목차 상자만 직접 움직인다.
      const box = tocList.getBoundingClientRect(), r = row.getBoundingClientRect();
      if (r.top < box.top) tocList.scrollTop -= box.top - r.top;
      else if (r.bottom > box.bottom) tocList.scrollTop += r.bottom - box.bottom;
    }

    // 본문 폭이 바뀌면 줄바꿈이 달라지므로, 화면 맨 위에 있던 블록을 제자리에 붙잡아 둔다.
    // 폭을 바꾸기 전에 부르고, 바꾼 뒤에 돌려받은 함수를 부른다.
    function holdReadingPosition() {
      const anchor = window.scrollY > 0 && Array.from(document.querySelectorAll('[data-line]'))
        .find(el => el.getBoundingClientRect().bottom > 0);
      const before = anchor && anchor.getBoundingClientRect().top;
      return () => {
        if (anchor) window.scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
      };
    }

    function clampTocWidth(px) {
      return Math.round(Math.max(TOC_MIN, Math.min(px, window.innerWidth * .8)));
    }
    function setTocWidth(px) {
      tocWidth = clampTocWidth(px);
      document.body.style.setProperty('--rp-toc-w', tocWidth + 'px');
      tocResize.setAttribute('aria-valuenow', tocWidth);
    }
    function saveTocWidth() {
      try { localStorage.setItem(TOC_WIDTH_KEY, String(tocWidth)); } catch (err) { /* 저장 실패 무시 */ }
    }
    function resizeToc(px) {
      const restorePosition = holdReadingPosition();
      setTocWidth(px);
      restorePosition();
      saveTocWidth();
    }
    // 저장된 폭은 그대로 두고, 창이 좁을 때 줄이는 일은 CSS(80vw)에 맡긴다.
    document.body.style.setProperty('--rp-toc-w', Math.max(TOC_MIN, tocWidth) + 'px');
    tocResize.title = t('끌어서 폭 조절, 더블클릭하면 기본 폭', 'Drag to resize, double-click to reset');
    tocResize.setAttribute('aria-label', t('목차 폭 조절', 'Resize table of contents'));
    tocResize.setAttribute('aria-valuemin', TOC_MIN);
    tocResize.setAttribute('aria-valuenow', tocWidth);

    tocResize.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const startX = e.clientX, startWidth = toc.offsetWidth;
      let width = null;
      const move = (ev) => {
        if (width === null && ev.clientX === startX) return;
        // 끄는 동안에는 목차 폭만 바꾼다. 본문까지 바꾸면 움직일 때마다 전체 줄바꿈을 다시 계산한다.
        width = clampTocWidth(startWidth + ev.clientX - startX);
        toc.style.width = width + 'px';
      };
      const end = () => {
        tocResize.removeEventListener('pointermove', move);
        tocResize.removeEventListener('lostpointercapture', end);
        tocResize.classList.remove('dragging');
        if (width === null) return;
        resizeToc(width);        // 본문은 놓을 때 한 번만 다시 배치한다
        toc.style.width = '';
      };
      tocResize.setPointerCapture(e.pointerId);
      tocResize.classList.add('dragging');
      tocResize.addEventListener('pointermove', move);
      tocResize.addEventListener('lostpointercapture', end);
    });
    tocResize.addEventListener('dblclick', () => resizeToc(TOC_DEFAULT));
    tocResize.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      resizeToc(toc.offsetWidth + (e.key === 'ArrowRight' ? 16 : -16));
    });

    tocMode.onclick = () => {
      const restorePosition = holdReadingPosition();
      tocFloating = !tocFloating;
      applyTocOpen();
      restorePosition();
      try { localStorage.setItem(TOC_FLOAT_KEY, tocFloating ? '1' : '0'); } catch (err) { /* 저장 실패 무시 */ }
      updateTocActive();
    };

    tocToggle.onclick = () => {
      const restorePosition = holdReadingPosition();
      tocOpen = !tocOpen;
      applyTocOpen();
      restorePosition();
      try { localStorage.setItem(TOC_KEY, tocOpen ? '1' : '0'); } catch (err) { /* 저장 실패 무시 */ }
      updateTocActive();
    };

    let tocFrame = 0;
    window.addEventListener('scroll', () => {
      if (!tocFrame) tocFrame = requestAnimationFrame(() => { tocFrame = 0; updateTocActive(); });
    }, { passive: true });

    // 본문이 늦게 채워지거나 편집으로 바뀌면 목차도 따라 갱신한다.
    let tocTimer = null;
    new MutationObserver(() => {
      clearTimeout(tocTimer);
      tocTimer = setTimeout(refreshToc, 150);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    applyTocOpen();
    refreshToc();

    render();
    restore();
    restoreHighlights();

    // VSCode 마크다운 프리뷰는 파일이 바뀌면(에이전트의 편집 포함) 스크립트를
    // 다시 로드하지 않고 본문 DOM 만 통째로 새로 그린다. 그러면 우리가 심어둔
    // <mark> 가 다 같이 날아가는데, 이 스크립트는 이미 로드된 상태(맨 위 가드)라
    // 재실행되지 않아 복원도 다시 일어나지 않는다. 본문에 있던 mark 가 갑자기
    // 하나도 안 남으면 본문이 새로 그려진 것으로 보고 다시 칠한다.
    const contentRoot = document.body;
    const bodyObserver = new MutationObserver(() => {
      const hadAny = notes.some(n => n.mark) || highlights.some(h => h.mark);
      if (!hadAny) return;
      const stillThere = contentRoot.querySelector('mark[data-note-id], mark[data-hl-id]');
      if (stillThere) return;   // 우리 mark 가 하나라도 남아 있으면 정상 상태
      // 다시 칠하는 동안 우리 스스로가 만드는 DOM 변경엔 반응하지 않도록 잠시 끊는다.
      bodyObserver.disconnect();
      notes.length = 0;
      highlights.length = 0;
      render();
      restore();
      restoreHighlights();
      bodyObserver.observe(contentRoot, { childList: true, subtree: true });
    });
    bodyObserver.observe(contentRoot, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
