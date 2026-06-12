/* =============================================
   editor.js — 리치 텍스트 에디터
   contentEditable 기반 포맷팅 도구
   붕어빵 틀처럼 텍스트를 예쁘게 찍어주는 역할!
   ============================================= */

const Editor = (() => {
  /* ── 자동저장 타이머 (디바운스용) ── */
  let _saveTimer = null;
  let _currentNoteId = null;

  /* ── DOM 요소 캐싱 ── */
  function _getElements() {
    return {
      titleInput: document.getElementById('editor-title'),
      contentArea: document.getElementById('editor-content'),
      editorPanel: document.querySelector('.app-layout__editor'),
      formatToolbar: document.getElementById('format-toolbar'),
      labelContainer: document.getElementById('editor-labels'),
      labelInput: document.getElementById('label-input'),
      dateInfo: document.getElementById('editor-date'),
      charCount: document.getElementById('editor-char-count')
    };
  }

  /* ── 초기화 ── */
  function init() {
    const els = _getElements();
    if (!els.contentArea) return;

    /* 에디터 단축키 핸들러 (Ctrl / Cmd + B, I, U, S) */
    els.contentArea.addEventListener('keydown', (e) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      if (!isCmdOrCtrl) return;

      const key = e.key.toLowerCase();

      /* 버전 1일 때는 단축키 기능 제한 */
      if (window.APP_VERSION === 1 && ['b', 'i', 'u', 's'].includes(key)) {
        if (key === 's') {
          /* Ctrl+S일 때는 브라우저 기본 저장창이 뜨도록 방치 */
          return;
        }
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: { message: '버전 1에서는 단축키를 사용할 수 없어요 🔒' }
        }));
        return;
      }

      if (key === 'b') {
        e.preventDefault();
        _executeCommand('bold');
        _updateToolbarState();
      } else if (key === 'i') {
        e.preventDefault();
        _executeCommand('italic');
        _updateToolbarState();
      } else if (key === 'u') {
        e.preventDefault();
        _executeCommand('underline');
        _updateToolbarState();
      } else if (key === 's') {
        e.preventDefault();
        /* 디바운스 타이머 취소 후 즉시 강제 수동 저장 */
        if (_saveTimer) clearTimeout(_saveTimer);
        _saveCurrentNote();
        window.dispatchEvent(new CustomEvent('show-toast', {
          detail: { message: '노트가 안전하게 저장되었습니다! 💾' }
        }));
      }
    });

    /* 포맷 툴바 버튼 이벤트 */
    els.formatToolbar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-command]');
      if (!btn) return;

      const command = btn.dataset.command;
      _executeCommand(command);
      _updateToolbarState();
    });

    /* 자동 저장: 제목 변경 시 */
    els.titleInput?.addEventListener('input', () => {
      _debounceSave();
    });

    /* 자동 저장: 본문 변경 시 */
    els.contentArea?.addEventListener('input', () => {
      _updateCharCount();
      _debounceSave();
    });

    /* 툴바 상태 업데이트: 커서 위치 변경 시 */
    document.addEventListener('selectionchange', () => {
      _updateToolbarState();
    });

    /* 라벨 입력 — Enter 키로 추가 */
    els.labelInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        _addLabel(els.labelInput.value.trim());
        els.labelInput.value = '';
      }
    });

    /* 체크리스트 클릭 핸들링 */
    els.contentArea?.addEventListener('change', (e) => {
      if (e.target.type === 'checkbox') {
        const item = e.target.closest('.checklist-item');
        if (item) {
          item.classList.toggle('checked', e.target.checked);
          _debounceSave();
        }
      }
    });

    /* 이미지 복사-붙여넣기 (Clipboard) 지원 */
    els.contentArea.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          e.preventDefault();
          if (window.APP_VERSION === 1) {
            window.dispatchEvent(new CustomEvent('show-toast', {
              detail: { message: '버전 1에서는 이미지 붙여넣기를 지원하지 않아요 🔒' }
            }));
            return;
          }
          const file = items[i].getAsFile();
          if (file) {
            _insertImageFile(file);
          }
        }
      }
    });

    /* 이미지 드래그 & 드롭 지원 (Visual Feedback 포함) */
    els.contentArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (window.APP_VERSION === 1) return;
      els.contentArea.classList.add('editor-content--dragover');
    });

    els.contentArea.addEventListener('dragleave', () => {
      if (window.APP_VERSION === 1) return;
      els.contentArea.classList.remove('editor-content--dragover');
    });

    els.contentArea.addEventListener('drop', (e) => {
      e.preventDefault();
      els.contentArea.classList.remove('editor-content--dragover');

      const files = e.dataTransfer?.files;
      if (!files) return;

      for (let i = 0; i < files.length; i++) {
        if (files[i].type.indexOf('image') !== -1) {
          if (window.APP_VERSION === 1) {
            window.dispatchEvent(new CustomEvent('show-toast', {
              detail: { message: '버전 1에서는 이미지 드롭을 지원하지 않아요 🔒' }
            }));
            return;
          }
          _insertImageFile(files[i]);
        }
      }
    });
  }

  /* ── 이미지 파일을 읽어서 에디터 커서 위치에 삽입 ── */
  function _insertImageFile(file) {
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64Src = event.target.result;

      /* M3 스타일의 이미지 요소 생성 */
      const img = document.createElement('img');
      img.src = base64Src;
      img.className = 'editor-image';
      img.alt = file.name || '삽입된 이미지';

      /* 현재 커서 위치에 이미지 노드 삽입 */
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(img);

        /* 커서를 이미지 다음 줄 또는 바로 뒤로 이동 */
        range.setStartAfter(img);
        range.setEndAfter(img);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        /* 커서가 없을 경우 에디터 맨 뒤에 렌더링 */
        const els = _getElements();
        els.contentArea.appendChild(img);
      }

      /* 저장 데이터 갱신 */
      _updateCharCount();
      _debounceSave();
    };
    reader.readAsDataURL(file);
  }

  /* ── 노트 열기 (에디터에 로드) ── */
  function openNote(noteId) {
    const note = NoteStore.getById(noteId);
    if (!note) return;

    _currentNoteId = noteId;
    const els = _getElements();

    /* 제목, 본문 표시 */
    els.titleInput.value = note.title;
    els.contentArea.innerHTML = note.content;

    /* 날짜 표시 */
    _updateDateInfo(note);

    /* 글자 수 표시 */
    _updateCharCount();

    /* 라벨 표시 */
    _renderLabels(note.labels);

    /* 에디터에 포커스 */
    els.contentArea.focus();
  }

  /* ── 현재 노트 ID 반환 ── */
  function getCurrentNoteId() {
    return _currentNoteId;
  }

  /* ── 에디터 초기화 (빈 상태) ── */
  function clear() {
    _currentNoteId = null;
    const els = _getElements();
    els.titleInput.value = '';
    els.contentArea.innerHTML = '';
    els.labelContainer.innerHTML = '';
    if (els.dateInfo) els.dateInfo.textContent = '';
    if (els.charCount) els.charCount.textContent = '';
  }

  /* ── 포맷 명령 실행 ── */
  function _executeCommand(command) {
    const els = _getElements();
    els.contentArea.focus();

    switch (command) {
      case 'bold':
        document.execCommand('bold', false);
        break;
      case 'italic':
        document.execCommand('italic', false);
        break;
      case 'underline':
        document.execCommand('underline', false);
        break;
      case 'strikethrough':
        document.execCommand('strikeThrough', false);
        break;
      case 'unorderedList':
        document.execCommand('insertUnorderedList', false);
        break;
      case 'orderedList':
        document.execCommand('insertOrderedList', false);
        break;
      case 'checklist':
        _insertChecklist();
        break;
      case 'heading':
        _cycleHeading();
        break;
      default:
        break;
    }
  }

  /* ── 체크리스트 삽입 ── */
  function _insertChecklist() {
    const html = '<div class="checklist-item"><input type="checkbox"><span>&nbsp;</span></div>';
    document.execCommand('insertHTML', false, html);
  }

  /* ── 제목 레벨 순환 (일반 → H2 → H3 → 일반) ── */
  function _cycleHeading() {
    const selection = window.getSelection();
    if (!selection.rangeCount) return;

    const parentBlock = selection.anchorNode?.parentElement?.closest('h2, h3, p, div');
    if (!parentBlock) {
      document.execCommand('formatBlock', false, 'h2');
      return;
    }

    const tag = parentBlock.tagName.toLowerCase();
    if (tag === 'h2') {
      document.execCommand('formatBlock', false, 'h3');
    } else if (tag === 'h3') {
      document.execCommand('formatBlock', false, 'p');
    } else {
      document.execCommand('formatBlock', false, 'h2');
    }
  }

  /* ── 툴바 버튼 활성 상태 업데이트 ── */
  function _updateToolbarState() {
    const toolbar = document.getElementById('format-toolbar');
    if (!toolbar) return;

    const commands = ['bold', 'italic', 'underline', 'strikeThrough'];
    commands.forEach(cmd => {
      const btn = toolbar.querySelector(`[data-command="${cmd === 'strikeThrough' ? 'strikethrough' : cmd}"]`);
      if (btn) {
        const isActive = document.queryCommandState(cmd);
        btn.setAttribute('aria-pressed', isActive.toString());
        if (isActive) {
          btn.classList.add('icon-btn--tonal');
        } else {
          btn.classList.remove('icon-btn--tonal');
        }
      }
    });
  }

  /* ── 디바운스 자동 저장 (500ms) ── */
  function _debounceSave() {
    if (_saveTimer) clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => {
      _saveCurrentNote();
    }, 500);
  }

  /* ── 현재 노트 저장 ── */
  function _saveCurrentNote() {
    if (!_currentNoteId) return;

    const els = _getElements();
    NoteStore.update(_currentNoteId, {
      title: els.titleInput.value,
      content: els.contentArea.innerHTML
    });
  }

  /* ── 라벨 렌더링 ── */
  function _renderLabels(labels) {
    const container = document.getElementById('editor-labels');
    if (!container) return;

    /* 기존 칩들 제거 (입력 필드는 유지) */
    const existingChips = container.querySelectorAll('.chip');
    existingChips.forEach(chip => chip.remove());

    /* 라벨 칩 추가 */
    const inputEl = document.getElementById('label-input');
    labels.forEach(label => {
      const chip = document.createElement('button');
      chip.className = 'chip chip--input';
      chip.innerHTML = `
        ${label}
        <span class="chip__delete material-symbols-outlined" data-label="${label}">close</span>
      `;

      /* 라벨 칩 클릭 시 검색 필터링을 트리거하는 커스텀 이벤트 발행 (버전 1 차단) */
      chip.addEventListener('click', (e) => {
        if (!e.target.closest('.chip__delete')) {
          if (window.APP_VERSION === 1) {
            window.dispatchEvent(new CustomEvent('show-toast', {
              detail: { message: '버전 1에서는 칩 필터링을 지원하지 않아요 🔒' }
            }));
            return;
          }
          window.dispatchEvent(new CustomEvent('filter-by-label', {
            detail: { label }
          }));
        }
      });

      container.insertBefore(chip, inputEl);
    });

    /* 라벨 삭제 이벤트 */
    container.querySelectorAll('.chip__delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        _removeLabel(btn.dataset.label);
      });
    });
  }

  /* ── 라벨 추가 ── */
  function _addLabel(label) {
    if (!label || !_currentNoteId) return;

    const note = NoteStore.getById(_currentNoteId);
    if (!note || note.labels.includes(label)) return;

    const newLabels = [...note.labels, label];
    NoteStore.update(_currentNoteId, { labels: newLabels });
    _renderLabels(newLabels);
  }

  /* ── 라벨 제거 ── */
  function _removeLabel(label) {
    if (!_currentNoteId) return;

    const note = NoteStore.getById(_currentNoteId);
    if (!note) return;

    const newLabels = note.labels.filter(l => l !== label);
    NoteStore.update(_currentNoteId, { labels: newLabels });
    _renderLabels(newLabels);
  }

  /* ── 날짜 정보 업데이트 ── */
  function _updateDateInfo(note) {
    const el = document.getElementById('editor-date');
    if (!el) return;

    const updated = new Date(note.updatedAt);
    const formatted = updated.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    el.textContent = `수정: ${formatted}`;
  }

  /* ── 글자 수 업데이트 ── */
  function _updateCharCount() {
    const el = document.getElementById('editor-char-count');
    const content = document.getElementById('editor-content');
    if (!el || !content) return;

    const text = content.innerText || '';
    el.textContent = `${text.length}자`;
  }

  /* ── 공개 API ── */
  return {
    init,
    openNote,
    getCurrentNoteId,
    clear
  };
})();
