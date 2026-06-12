/* =============================================
   noteStore.js — 노트 데이터 CRUD (localStorage)
   이름표 붙인 창고 같은 역할!
   데이터를 저장하고, 꺼내고, 수정하고, 삭제합니다.
   ============================================= */

const NoteStore = (() => {
  /* ── 저장소 키 ── */
  const STORAGE_KEY = 'md3-notes-app';

  /* ── 기본 샘플 노트 (처음 실행 시 넣어줄 데이터) ── */
  const SAMPLE_NOTES = [
    {
      id: _generateId(),
      title: '📝 Material 3 노트앱에 오신 것을 환영합니다!',
      content: '<p>이 앱은 Google Material 3 디자인 시스템으로 만들어졌습니다.</p><p>주요 기능:</p><ul><li>✅ 노트 생성, 편집, 삭제</li><li>✅ 리치 텍스트 포맷팅</li><li>✅ 검색 기능</li><li>✅ 라벨 분류</li><li>✅ 다크/라이트 모드</li><li>✅ 즐겨찾기 & 고정</li></ul>',
      labels: ['시작하기'],
      isPinned: true,
      isFavorite: false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: _generateId(),
      title: '🎨 Material 3 디자인 팁',
      content: '<p>M3의 핵심 원칙은 <strong>개인화</strong>, <strong>접근성</strong>, <strong>적응성</strong>입니다.</p><p>Dynamic Color를 통해 사용자의 배경화면에서 색상을 추출하여 앱 전체에 적용할 수 있어요.</p>',
      labels: ['디자인', '팁'],
      isPinned: false,
      isFavorite: true,
      isDeleted: false,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: _generateId(),
      title: '📋 할 일 목록',
      content: '<div class="checklist-item"><input type="checkbox" checked><span>프로젝트 기획서 작성</span></div><div class="checklist-item"><input type="checkbox"><span>디자인 시안 검토</span></div><div class="checklist-item"><input type="checkbox"><span>코드 리뷰 진행</span></div>',
      labels: ['업무'],
      isPinned: false,
      isFavorite: false,
      isDeleted: false,
      createdAt: new Date(Date.now() - 172800000).toISOString(),
      updatedAt: new Date(Date.now() - 172800000).toISOString()
    }
  ];

  /* ── 고유 ID 생성 (타임스탬프 + 랜덤) ── */
  function _generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
  }

  /* ── localStorage에서 전체 노트 가져오기 ── */
  function _loadAll() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('노트 로드 실패:', e);
      return null;
    }
  }

  /* ── localStorage에 전체 노트 저장하기 ── */
  function _saveAll(notes) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch (e) {
      console.error('노트 저장 실패:', e);
    }
  }

  /* ── 변경 이벤트 발행 (UI 업데이트 트리거) ── */
  function _emit(action, noteData) {
    window.dispatchEvent(new CustomEvent('notes-changed', {
      detail: { action, note: noteData }
    }));
  }

  /* ── 초기화 (첫 실행 시 샘플 데이터 넣기) ── */
  function init() {
    const existing = _loadAll();
    if (!existing) {
      _saveAll(SAMPLE_NOTES);
    }
  }

  /* ── 전체 노트 가져오기 (삭제되지 않은 것만) ── */
  function getAll() {
    const notes = _loadAll() || [];
    return notes.filter(n => !n.isDeleted);
  }

  /* ── 삭제된 노트 (휴지통) ── */
  function getTrash() {
    const notes = _loadAll() || [];
    return notes.filter(n => n.isDeleted);
  }

  /* ── 즐겨찾기 노트 ── */
  function getFavorites() {
    return getAll().filter(n => n.isFavorite);
  }

  /* ── 특정 노트 가져오기 ── */
  function getById(id) {
    const notes = _loadAll() || [];
    return notes.find(n => n.id === id) || null;
  }

  /* ── 새 노트 생성 ── */
  function create(data = {}) {
    const notes = _loadAll() || [];
    const newNote = {
      id: _generateId(),
      title: data.title || '',
      content: data.content || '',
      labels: data.labels || [],
      isPinned: false,
      isFavorite: false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    notes.unshift(newNote);
    _saveAll(notes);
    _emit('created', newNote);
    return newNote;
  }

  /* ── 노트 수정 ── */
  function update(id, changes) {
    const notes = _loadAll() || [];
    const index = notes.findIndex(n => n.id === id);
    if (index === -1) return null;

    notes[index] = {
      ...notes[index],
      ...changes,
      updatedAt: new Date().toISOString()
    };
    _saveAll(notes);
    _emit('updated', notes[index]);
    return notes[index];
  }

  /* ── 노트 휴지통으로 보내기 (소프트 삭제) ── */
  function softDelete(id) {
    return update(id, { isDeleted: true, isPinned: false });
  }

  /* ── 노트 복원 ── */
  function restore(id) {
    return update(id, { isDeleted: false });
  }

  /* ── 노트 영구 삭제 ── */
  function hardDelete(id) {
    const notes = _loadAll() || [];
    const filtered = notes.filter(n => n.id !== id);
    _saveAll(filtered);
    _emit('deleted', { id });
  }

  /* ── 휴지통 비우기 ── */
  function emptyTrash() {
    const notes = _loadAll() || [];
    const filtered = notes.filter(n => !n.isDeleted);
    _saveAll(filtered);
    _emit('trash-emptied', null);
  }

  /* ── 즐겨찾기 토글 ── */
  function toggleFavorite(id) {
    const note = getById(id);
    if (!note) return null;
    return update(id, { isFavorite: !note.isFavorite });
  }

  /* ── 고정 토글 ── */
  function togglePin(id) {
    const note = getById(id);
    if (!note) return null;
    return update(id, { isPinned: !note.isPinned });
  }

  /* ── 검색 (제목 + 본문) ── */
  function search(query) {
    if (!query || !query.trim()) return getAll();
    const q = query.toLowerCase().trim();
    return getAll().filter(note => {
      const titleMatch = note.title.toLowerCase().includes(q);
      /* HTML 태그 제거 후 텍스트만 검색 */
      const plainContent = note.content.replace(/<[^>]*>/g, '').toLowerCase();
      const contentMatch = plainContent.includes(q);
      const labelMatch = note.labels.some(l => l.toLowerCase().includes(q));
      return titleMatch || contentMatch || labelMatch;
    });
  }

  /* ── 라벨로 필터링 ── */
  function filterByLabel(label) {
    if (!label) return getAll();
    return getAll().filter(note => note.labels.includes(label));
  }

  /* ── 모든 라벨 목록 ── */
  function getAllLabels() {
    const notes = getAll();
    const labelSet = new Set();
    notes.forEach(note => {
      note.labels.forEach(label => labelSet.add(label));
    });
    return [...labelSet].sort();
  }

  /* ── 정렬 (고정된 노트 우선, 그 다음 업데이트순) ── */
  function getSorted(notes) {
    return [...notes].sort((a, b) => {
      /* 고정된 노트가 항상 위 */
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      /* 같은 고정 상태면 최신 수정순 */
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
  }

  /* ── 공개 API ── */
  return {
    init,
    getAll,
    getTrash,
    getFavorites,
    getById,
    create,
    update,
    softDelete,
    restore,
    hardDelete,
    emptyTrash,
    toggleFavorite,
    togglePin,
    search,
    filterByLabel,
    getAllLabels,
    getSorted
  };
})();
