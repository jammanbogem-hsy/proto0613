/* 전역 버전 설정 (폴백용) */
window.APP_VERSION = window.APP_VERSION || (localStorage.getItem('md3-notes-version') === '1' ? 1 : 2);

const App = (() => {
  /* ── 현재 네비게이션 상태 ── */
  let _currentView = 'all'; // 'all' | 'favorites' | 'trash'
  let _selectedNoteId = null;

  /* ── DOM 요소 ── */
  function _els() {
    return {
      noteList: document.getElementById('note-list'),
      appLayout: document.querySelector('.app-layout'),
      navItems: document.querySelectorAll('.nav-rail__item, .bottom-nav__item'),
      listTitle: document.getElementById('list-title'),
      listCount: document.getElementById('list-count'),
      emptyState: document.getElementById('empty-state'),
      emptyIcon: document.getElementById('empty-icon'),
      emptyTitle: document.getElementById('empty-title'),
      emptyDesc: document.getElementById('empty-desc'),
      editorEmpty: document.getElementById('editor-empty-state'),
      editorMain: document.getElementById('editor-main'),
      snackbar: document.getElementById('snackbar'),
      snackbarText: document.getElementById('snackbar-text'),
      snackbarAction: document.getElementById('snackbar-action'),
      deleteDialog: document.getElementById('delete-dialog'),
      deleteDialogTitle: document.getElementById('delete-dialog-title'),
      deleteDialogContent: document.getElementById('delete-dialog-content'),
      mobileBackBtn: document.getElementById('mobile-back-btn')
    };
  }

  /* ── 초기화 ── */
  function init() {
    /* 각 모듈 초기화 */
    NoteStore.init();
    Theme.init();
    Editor.init();
    Search.init();

    /* 버전 UI 설정 동기화 */
    _syncVersionUI();

    /* 버전 변경 이벤트 바인딩 */
    _bindVersionToggle();

    /* 네비게이션 이벤트 */
    _bindNavigation();

    /* 새 노트 버튼 */
    _bindCreateNote();

    /* 노트 변경 감지 → 목록 새로고침 */
    window.addEventListener('notes-changed', () => {
      _renderNoteList();
    });

    /* 검색 결과 → 목록에 반영 */
    window.addEventListener('search-results', (e) => {
      const { query, results } = e.detail;
      _renderNoteList(results, query);
    });

    /* 라벨 클릭 → 해당 라벨로 필터링 */
    window.addEventListener('filter-by-label', (e) => {
      const { label } = e.detail;
      _filterByLabelText(label);
    });

    /* 토스트 알림 표시 감지 */
    window.addEventListener('show-toast', (e) => {
      _showSnackbar(e.detail.message);
    });

    /* 에디터 액션 버튼들 */
    _bindEditorActions();

    /* 모바일 뒤로가기 */
    _bindMobileBack();

    /* 다이얼로그 */
    _bindDialog();

    /* 🌊 리플 이펙트 (글로벌 이벤트 위임) */
    _bindRippleEffect();

    /* 첫 렌더링 */
    _renderNoteList();
  }

  /* ================================================
     🌊 리플 이펙트 시스템 (material-web md-ripple 재현)
     클릭 위치 기반 원형 파동
     ================================================ */
  function _bindRippleEffect() {
    document.addEventListener('pointerdown', (e) => {
      /* 버전 1일 때는 물결 리플 이펙트 차단! */
      if (window.APP_VERSION === 1) return;

      /* 리플 대상: .ripple-surface 또는 .fab, .btn, .note-card */
      const target = e.target.closest('.ripple-surface, .fab, .btn, .note-card');
      if (!target) return;

      const rect = target.getBoundingClientRect();
      /* 대상의 대각선 길이에 비례한 리플 크기 */
      const maxDim = Math.max(rect.width, rect.height);
      const rippleSize = maxDim * 2.5;

      /* 클릭 위치 계산 */
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      /* 리플 요소 생성 */
      const ripple = document.createElement('span');
      ripple.className = 'ripple-effect';
      ripple.style.width = ripple.style.height = `${rippleSize}px`;
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      ripple.style.marginLeft = `${-rippleSize / 2}px`;
      ripple.style.marginTop = `${-rippleSize / 2}px`;

      /* overflow: hidden 보장 */
      target.style.overflow = 'hidden';
      target.style.position = target.style.position || 'relative';

      target.appendChild(ripple);

      /* 애니메이션 끝나면 자동 삭제 */
      ripple.addEventListener('animationend', () => {
        ripple.remove();
      });
    });
  }

  /* ================================================
     네비게이션 (Nav Rail + Bottom Nav)
     ================================================ */
  function _bindNavigation() {
    document.addEventListener('click', (e) => {
      const navItem = e.target.closest('[data-nav]');
      if (!navItem) return;

      const view = navItem.dataset.nav;
      _switchView(view);
    });
  }

  function _switchView(view) {
    _currentView = view;

    /* 모든 네비게이션 아이템의 선택 상태 업데이트 */
    document.querySelectorAll('[data-nav]').forEach(item => {
      item.setAttribute('aria-selected', item.dataset.nav === view ? 'true' : 'false');
    });

    /* 헤더 타이틀 변경 */
    const els = _els();
    const titles = { all: '모든 노트', favorites: '즐겨찾기', trash: '휴지통' };
    if (els.listTitle) els.listTitle.textContent = titles[view] || '노트';

    /* 검색 초기화 */
    const searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = '';

    /* 에디터 초기화 */
    Editor.clear();
    _selectedNoteId = null;
    _showEditorEmpty(true);

    /* 목록 새로고침 */
    _renderNoteList();
  }

  /* ================================================
     노트 생성
     ================================================ */
  function _bindCreateNote() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="create-note"]');
      if (!btn) return;

      /* 휴지통에서는 새 노트 생성 안 됨 */
      if (_currentView === 'trash') {
        _showSnackbar('휴지통에서는 새 노트를 만들 수 없어요');
        return;
      }

      const newNote = NoteStore.create({
        title: '',
        content: ''
      });

      _selectedNoteId = newNote.id;
      _renderNoteList();
      Editor.openNote(newNote.id);
      _showEditorEmpty(false);

      /* 모바일: 에디터 화면으로 전환 */
      _openMobileEditor();

      /* 제목 입력에 포커스 */
      setTimeout(() => {
        document.getElementById('editor-title')?.focus();
      }, 100);
    });
  }

  /* ================================================
     노트 목록 렌더링 (Staggered 애니메이션 지원)
     ================================================ */
  function _renderNoteList(customList = null, searchQuery = '') {
    const els = _els();
    if (!els.noteList) return;

    /* 뷰에 따라 노트 가져오기 */
    let notes;
    if (customList) {
      notes = customList;
    } else {
      switch (_currentView) {
        case 'favorites':
          notes = NoteStore.getFavorites();
          break;
        case 'trash':
          notes = NoteStore.getTrash();
          break;
        default:
          notes = NoteStore.getAll();
      }
    }

    /* 정렬 (고정 우선, 최신순) */
    notes = NoteStore.getSorted(notes);

    /* 노트 수 표시 */
    if (els.listCount) {
      els.listCount.textContent = `${notes.length}개`;
    }

    /* 🗑️ 휴지통 비우기 버튼 동적 제어 (버전 1에서는 노출하지 않음) */
    const headerTop = document.querySelector('.list-header__top');
    let emptyBtn = document.getElementById('empty-trash-btn');

    if (_currentView === 'trash' && window.APP_VERSION !== 1) {
      if (!emptyBtn && headerTop) {
        emptyBtn = document.createElement('button');
        emptyBtn.id = 'empty-trash-btn';
        emptyBtn.className = 'btn btn--text ripple-surface';
        emptyBtn.style.padding = '0 8px';
        emptyBtn.style.height = '32px';
        emptyBtn.style.fontSize = '0.8125rem';
        emptyBtn.style.color = 'var(--md-sys-color-error)';
        emptyBtn.innerHTML = `
          <span class="material-symbols-outlined" style="font-size:16px;">delete_forever</span>
          <span>휴지통 비우기</span>
        `;

        /* 클릭 시 휴지통 비우기 다이얼로그 호출 */
        emptyBtn.addEventListener('click', () => {
          _showEmptyTrashDialog();
        });

        headerTop.appendChild(emptyBtn);
      }

      if (emptyBtn) {
        emptyBtn.disabled = (notes.length === 0);
        emptyBtn.style.opacity = (notes.length === 0) ? '0.5' : '1';
        emptyBtn.style.pointerEvents = (notes.length === 0) ? 'none' : 'auto';
      }
    } else {
      if (emptyBtn) {
        emptyBtn.remove();
      }
    }

    /* 빈 상태 처리 */
    if (notes.length === 0) {
      els.noteList.innerHTML = '';
      _showEmptyState(true);
      return;
    }

    _showEmptyState(false);

    /* 노트 카드 HTML 생성 (stagger 인덱스 포함) */
    els.noteList.innerHTML = notes.map((note, i) => _createNoteCardHTML(note, searchQuery, i)).join('');

    /* 카드 클릭 이벤트 */
    els.noteList.querySelectorAll('.note-card').forEach(card => {
      card.addEventListener('click', (e) => {
        /* 라벨 칩 클릭 시 즉시 검색창에 적용하여 필터링 (버전 1에서는 차단) */
        const chip = e.target.closest('.chip');
        if (chip && !e.target.closest('.chip__delete')) {
          if (window.APP_VERSION === 1) {
            _showSnackbar('버전 1에서는 칩 필터링을 지원하지 않아요 🔒');
            return;
          }
          const labelText = chip.textContent.trim();
          _filterByLabelText(labelText);
          return;
        }

        /* 액션 버튼 클릭은 무시 */
        if (e.target.closest('.icon-btn')) return;

        const noteId = card.dataset.noteId;
        _selectNote(noteId);
      });
    });

    /* 카드 내부 액션 버튼들 */
    _bindCardActions();

    /* 선택된 노트 하이라이트 유지 */
    if (_selectedNoteId) {
      const selected = els.noteList.querySelector(`[data-note-id="${_selectedNoteId}"]`);
      selected?.classList.add('note-card--selected');
    }
  }

  /* ── 노트 카드 HTML 생성 (stagger index 지원) ── */
  function _createNoteCardHTML(note, searchQuery = '', index = 0) {
    const title = note.title || '제목 없음';
    const plainContent = note.content.replace(/<[^>]*>/g, '');
    const preview = plainContent.substring(0, 100) || '내용 없음';

    const displayTitle = searchQuery ? Search.highlightText(_escapeHtml(title), searchQuery) : _escapeHtml(title);
    const displayPreview = searchQuery ? Search.highlightText(_escapeHtml(preview), searchQuery) : _escapeHtml(preview);

    const date = new Date(note.updatedAt);
    const dateStr = _formatDate(date);

    const labelsHTML = note.labels.map(l =>
      `<span class="chip" style="height:24px;font-size:0.6875rem;padding:0 8px;">${_escapeHtml(l)}</span>`
    ).join('');

    const isTrash = _currentView === 'trash';

    return `
      <article class="note-card ${_selectedNoteId === note.id ? 'note-card--selected' : ''}"
               data-note-id="${note.id}"
               tabindex="0"
               aria-label="${_escapeHtml(title)}"
               style="--card-index: ${index}">
        ${note.isPinned ? '<span class="note-card__pin material-symbols-outlined" style="font-size:16px;font-variation-settings:\'FILL\' 1">push_pin</span>' : ''}
        <div class="note-card__title">${displayTitle}</div>
        <div class="note-card__preview">${displayPreview}</div>
        <div class="note-card__meta">
          <span class="note-card__date">${dateStr}</span>
          <div class="note-card__actions">
            ${isTrash ? `
              <button class="icon-btn" data-action="restore" data-note-id="${note.id}" aria-label="복원" title="복원">
                <span class="material-symbols-outlined" style="font-size:18px;">restore_from_trash</span>
              </button>
              <button class="icon-btn" data-action="hard-delete" data-note-id="${note.id}" aria-label="영구삭제" title="영구 삭제">
                <span class="material-symbols-outlined" style="font-size:18px;">delete_forever</span>
              </button>
            ` : `
              <button class="icon-btn" data-action="toggle-fav" data-note-id="${note.id}"
                      aria-label="즐겨찾기" aria-pressed="${note.isFavorite}" title="즐겨찾기">
                <span class="material-symbols-outlined" style="font-size:18px;${note.isFavorite ? "font-variation-settings:'FILL' 1;color:var(--md-sys-color-primary);" : ''}">star</span>
              </button>
              <button class="icon-btn" data-action="delete" data-note-id="${note.id}" aria-label="삭제" title="삭제">
                <span class="material-symbols-outlined" style="font-size:18px;">delete</span>
              </button>
            `}
          </div>
        </div>
        ${labelsHTML ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${labelsHTML}</div>` : ''}
      </article>
    `;
  }

  /* ── 카드 액션 버튼 이벤트 ── */
  function _bindCardActions() {
    const noteList = document.getElementById('note-list');
    if (!noteList) return;

    /* 이벤트 위임 */
    noteList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      e.stopPropagation();

      const action = btn.dataset.action;
      const noteId = btn.dataset.noteId;

      switch (action) {
        case 'toggle-fav':
          NoteStore.toggleFavorite(noteId);
          break;
        case 'delete':
          NoteStore.softDelete(noteId);
          if (_selectedNoteId === noteId) {
            Editor.clear();
            _selectedNoteId = null;
            _showEditorEmpty(true);
          }
          _showSnackbar('노트가 휴지통으로 이동했어요', '실행취소', () => {
            NoteStore.restore(noteId);
          });
          break;
        case 'restore':
          NoteStore.restore(noteId);
          _showSnackbar('노트가 복원되었어요');
          break;
        case 'hard-delete':
          _showDeleteDialog(noteId);
          break;
      }
    }, { capture: false });
  }

  /* ── 노트 선택 ── */
  function _selectNote(noteId) {
    _selectedNoteId = noteId;

    /* 카드 하이라이트 업데이트 */
    document.querySelectorAll('.note-card').forEach(card => {
      card.classList.toggle('note-card--selected', card.dataset.noteId === noteId);
    });

    /* 휴지통이면 에디터에서 읽기 전용으로 표시 */
    if (_currentView === 'trash') {
      const note = NoteStore.getById(noteId);
      if (!note) return;

      const titleInput = document.getElementById('editor-title');
      const content = document.getElementById('editor-content');
      if (titleInput) {
        titleInput.value = note.title;
        titleInput.readOnly = true;
      }
      if (content) {
        content.innerHTML = note.content;
        content.contentEditable = 'false';
      }
      _showEditorEmpty(false);
      _openMobileEditor();
      return;
    }

    /* 에디터에 노트 로드 */
    const titleInput = document.getElementById('editor-title');
    const content = document.getElementById('editor-content');
    if (titleInput) titleInput.readOnly = false;
    if (content) content.contentEditable = 'true';

    Editor.openNote(noteId);
    _showEditorEmpty(false);

    /* 모바일: 에디터 화면으로 전환 */
    _openMobileEditor();
  }

  /* ================================================
     에디터 액션 버튼들
     ================================================ */
  function _bindEditorActions() {
    document.addEventListener('click', (e) => {
      const action = e.target.closest('[data-editor-action]')?.dataset.editorAction;
      if (!action) return;

      const noteId = Editor.getCurrentNoteId();
      if (!noteId) return;

      switch (action) {
        case 'toggle-pin':
          NoteStore.togglePin(noteId);
          _updatePinButton(noteId);
          break;
        case 'toggle-fav':
          NoteStore.toggleFavorite(noteId);
          _updateFavButton(noteId);
          break;
        case 'delete':
          NoteStore.softDelete(noteId);
          Editor.clear();
          _selectedNoteId = null;
          _showEditorEmpty(true);
          _closeMobileEditor();
          _showSnackbar('노트가 휴지통으로 이동했어요');
          break;
      }
    });
  }

  /* ── 고정 버튼 상태 업데이트 ── */
  function _updatePinButton(noteId) {
    const note = NoteStore.getById(noteId);
    if (!note) return;
    const btn = document.querySelector('[data-editor-action="toggle-pin"]');
    if (btn) {
      btn.setAttribute('aria-pressed', note.isPinned.toString());
      const icon = btn.querySelector('.material-symbols-outlined');
      if (icon) {
        icon.style.fontVariationSettings = note.isPinned ? "'FILL' 1" : "'FILL' 0";
      }
    }
  }

  /* ── 즐겨찾기 버튼 상태 업데이트 ── */
  function _updateFavButton(noteId) {
    const note = NoteStore.getById(noteId);
    if (!note) return;
    const btn = document.querySelector('[data-editor-action="toggle-fav"]');
    if (btn) {
      btn.setAttribute('aria-pressed', note.isFavorite.toString());
      const icon = btn.querySelector('.material-symbols-outlined');
      if (icon) {
        icon.style.fontVariationSettings = note.isFavorite ? "'FILL' 1" : "'FILL' 0";
      }
    }
  }

  /* ================================================
     빈 상태 (Empty State) 관리
     ================================================ */
  function _showEmptyState(show) {
    const els = _els();
    if (!els.emptyState) return;

    els.emptyState.classList.toggle('hidden', !show);

    if (show) {
      const config = {
        all: { icon: 'edit_note', title: '노트가 없어요', desc: '새 노트를 만들어보세요!' },
        favorites: { icon: 'star', title: '즐겨찾기가 비어있어요', desc: '별표를 눌러 즐겨찾기에 추가하세요' },
        trash: { icon: 'delete', title: '휴지통이 비어있어요', desc: '삭제된 노트가 여기에 표시됩니다' }
      };
      const c = config[_currentView] || config.all;
      if (els.emptyIcon) els.emptyIcon.textContent = c.icon;
      if (els.emptyTitle) els.emptyTitle.textContent = c.title;
      if (els.emptyDesc) els.emptyDesc.textContent = c.desc;
    }
  }

  function _showEditorEmpty(show) {
    const els = _els();
    if (els.editorEmpty) els.editorEmpty.classList.toggle('hidden', !show);
    if (els.editorMain) els.editorMain.classList.toggle('hidden', show);
  }

  /* ================================================
     모바일 에디터 전환
     ================================================ */
  function _openMobileEditor() {
    const layout = document.querySelector('.app-layout');
    layout?.classList.add('app-layout--editor-open');
  }

  function _closeMobileEditor() {
    const layout = document.querySelector('.app-layout');
    layout?.classList.remove('app-layout--editor-open');
  }

  function _bindMobileBack() {
    document.addEventListener('click', (e) => {
      if (e.target.closest('#mobile-back-btn')) {
        _closeMobileEditor();
      }
    });
  }

  /* ================================================
     삭제 및 휴지통 비우기 확인 다이얼로그 (M3)
     ================================================ */
  let _pendingDeleteId = null;
  let _isPendingEmptyTrash = false; // 휴지통 비우기 대기 플래그

  function _bindDialog() {
    const dialog = document.getElementById('delete-dialog');
    if (!dialog) return;

    /* 확인 버튼 */
    document.getElementById('delete-confirm-btn')?.addEventListener('click', () => {
      if (_isPendingEmptyTrash) {
        NoteStore.emptyTrash();
        _isPendingEmptyTrash = false;
        _showSnackbar('휴지통을 깨끗하게 비웠어요 🧹');
      } else if (_pendingDeleteId) {
        NoteStore.hardDelete(_pendingDeleteId);
        _pendingDeleteId = null;
        _showSnackbar('노트가 영구 삭제되었어요');
      }
      dialog.close();
    });

    /* 취소 버튼 */
    document.getElementById('delete-cancel-btn')?.addEventListener('click', () => {
      _pendingDeleteId = null;
      _isPendingEmptyTrash = false;
      dialog.close();
    });

    /* 배경 클릭으로 닫기 */
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        _pendingDeleteId = null;
        _isPendingEmptyTrash = false;
        dialog.close();
      }
    });
  }

  function _showDeleteDialog(noteId) {
    _pendingDeleteId = noteId;
    _isPendingEmptyTrash = false;

    const dialog = document.getElementById('delete-dialog');
    const title = document.getElementById('delete-dialog-title');
    const content = document.getElementById('delete-dialog-content');
    const confirmBtn = document.getElementById('delete-confirm-btn');

    if (title) title.textContent = '노트 영구 삭제';
    if (content) content.textContent = '이 노트를 영구적으로 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.';
    if (confirmBtn) {
      confirmBtn.textContent = '삭제';
      confirmBtn.className = 'btn btn--danger';
    }

    dialog?.showModal();
  }

  function _showEmptyTrashDialog() {
    _isPendingEmptyTrash = true;
    _pendingDeleteId = null;

    const dialog = document.getElementById('delete-dialog');
    const title = document.getElementById('delete-dialog-title');
    const content = document.getElementById('delete-dialog-content');
    const confirmBtn = document.getElementById('delete-confirm-btn');

    if (title) title.textContent = '휴지통 비우기';
    if (content) content.textContent = '휴지통의 모든 노트를 영구적으로 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.';
    if (confirmBtn) {
      confirmBtn.textContent = '비우기';
      confirmBtn.className = 'btn btn--danger';
    }

    dialog?.showModal();
  }

  /* ================================================
     스낵바 (알림 토스트) — 향상된 모션
     ================================================ */
  let _snackbarTimer = null;

  function _showSnackbar(message, actionText = '', actionCallback = null) {
    const els = _els();
    if (!els.snackbar) return;

    /* 이전 타이머 취소 */
    if (_snackbarTimer) clearTimeout(_snackbarTimer);

    /* 이전 애니메이션 클래스 제거 */
    els.snackbar.classList.remove('snackbar--visible', 'snackbar--exiting');

    /* 강제 리플로우 (애니메이션 리셋) */
    void els.snackbar.offsetWidth;

    els.snackbarText.textContent = message;

    /* 액션 버튼 */
    if (actionText && actionCallback) {
      els.snackbarAction.textContent = actionText;
      els.snackbarAction.classList.remove('hidden');
      els.snackbarAction.onclick = () => {
        actionCallback();
        _hideSnackbar();
      };
    } else {
      els.snackbarAction.classList.add('hidden');
    }

    /* 표시 */
    els.snackbar.classList.add('snackbar--visible');

    /* 4초 후 자동 숨김 */
    _snackbarTimer = setTimeout(_hideSnackbar, 4000);
  }

  function _hideSnackbar() {
    const snackbar = document.getElementById('snackbar');
    if (!snackbar) return;

    snackbar.classList.remove('snackbar--visible');
    snackbar.classList.add('snackbar--exiting');

    /* 퇴장 애니메이션 후 클래스 제거 */
    setTimeout(() => {
      snackbar.classList.remove('snackbar--exiting');
    }, 400);
  }

  /* ================================================
     🏷️ 라벨 즉시 필터링 처리
     ================================================ */
  function _filterByLabelText(labelText) {
    const searchInput = document.getElementById('search-input');
    if (!searchInput) return;

    /* 휴지통 뷰라면 전체 노트 뷰로 전환하고 필터링 (UX 배려) */
    if (_currentView === 'trash') {
      _switchView('all');
    }

    searchInput.value = labelText;

    /* 검색 초기화 버튼 노출 설정 */
    const searchClear = document.getElementById('search-clear');
    if (searchClear) {
      searchClear.classList.remove('hidden');
    }

    /* input 이벤트를 강제로 발생시켜 Search 모듈의 디바운서 작동 유도 */
    const event = new Event('input', { bubbles: true });
    searchInput.dispatchEvent(event);
  }

  /* ================================================
     유틸리티 함수
     ================================================ */

  /* HTML 이스케이프 (XSS 방지) */
  function _escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /* 날짜 포맷 (오늘/어제/그 외) */
  function _formatDate(date) {
    const now = new Date();
    const diff = now - date;
    const oneDay = 86400000;

    if (diff < oneDay && date.getDate() === now.getDate()) {
      return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    }
    if (diff < oneDay * 2) {
      return '어제';
    }
    if (date.getFullYear() === now.getFullYear()) {
      return date.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
    }
    return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  /* ── 버전 UI 동기화 (aria-pressed 상태 반영) ── */
  function _syncVersionUI() {
    const v1Btn = document.getElementById('version-v1');
    const v2Btn = document.getElementById('version-v2');
    
    if (v1Btn && v2Btn) {
      const isV1 = window.APP_VERSION === 1;
      v1Btn.setAttribute('aria-pressed', isV1 ? 'true' : 'false');
      v2Btn.setAttribute('aria-pressed', isV1 ? 'false' : 'true');
    }
  }

  /* ── 버전 선택 버튼 이벤트 바인딩 (화면 튕김 방지 SPA 갱신형!) ── */
  function _bindVersionToggle() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.version-btn');
      if (!btn) return;

      e.preventDefault();
      e.stopPropagation();

      const targetVersion = parseInt(btn.dataset.version, 10);
      if (window.APP_VERSION === targetVersion) return; // 이미 동일 버전이면 동작하지 않음

      /* 스토리지에 버전 저장 */
      localStorage.setItem('md3-notes-version', targetVersion);
      window.APP_VERSION = targetVersion;
      document.documentElement.setAttribute('data-app-version', targetVersion);

      _syncVersionUI();

      /* 🔄 페이지 전체 새로고침 없이 즉시 화면 업데이트! */
      _renderNoteList(); // 목록 즉시 리렌더링 (휴지통 버튼 등 제어)

      /* 에디터 내부의 라벨 칩들도 갱신하기 위해 현재 열려있는 노트 재로드 */
      const currentNoteId = Editor.getCurrentNoteId();
      if (currentNoteId) {
        Editor.openNote(currentNoteId);
      }

      /* 알림창 띄우기 (튕김 유발하는 reload() 완전 제거!) */
      const msg = targetVersion === 1 
        ? '기본 머티리얼 에디션(v1)으로 즉시 전환되었습니다! 🔒' 
        : '프리미엄 힙 에디션(v2)으로 즉시 전환되었습니다! ⚡';
      _showSnackbar(msg);
    });
  }

  /* ── 공개 API ── */
  return { init };
})();

/* ── 앱 시작! ── */
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
